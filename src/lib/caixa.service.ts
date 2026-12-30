import type { PrismaClient } from "@prisma/client";
import { addMoney, roundMoney, subMoney } from "@/lib/money";
import {
  buildSaoPauloDate,
  formatIsoDateLocal,
  parseIsoDateLocal,
} from "@/lib/operational-week";

export const CATEGORIAS_DESPESA = [
  { value: "ALUGUEL", label: "Aluguel" },
  { value: "ENERGIA_AGUA", label: "Energia / Água / Internet" },
  { value: "EQUIPE", label: "Equipe / Diária" },
  { value: "MOTOBOY", label: "Motoboy / Entregas" },
  { value: "MANUTENCAO", label: "Manutenção / Gelo / Limpeza" },
  { value: "OUTROS", label: "Outras Despesas" },
] as const;

export function getDayRangeSaoPaulo(isoDate: string): {
  start: Date;
  end: Date;
} {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) {
    const todayIso = formatIsoDateLocal(new Date());
    return getDayRangeSaoPaulo(todayIso);
  }
  const [, y, m, d] = match;
  return {
    start: buildSaoPauloDate(Number(y), Number(m), Number(d), "start"),
    end: buildSaoPauloDate(Number(y), Number(m), Number(d), "end"),
  };
}

export function calcularEsperadoGaveta(params: {
  valorAbertura: number;
  vendasDinheiro: number;
  suprimentos: number;
  sangrias: number;
  despesasGaveta: number;
}): number {
  const entradas = addMoney(
    params.valorAbertura,
    params.vendasDinheiro,
    params.suprimentos
  );
  const saidas = addMoney(params.sangrias, params.despesasGaveta);
  return subMoney(entradas, saidas);
}

export async function abrirCaixaService(
  db: PrismaClient,
  input: {
    dataReferencia?: string;
    operadorAbertura: string;
    valorAbertura: number;
    observacoes?: string;
  }
) {
  const dataRef = input.dataReferencia || formatIsoDateLocal(new Date());

  const existente = await db.caixaSessao.findUnique({
    where: { dataReferencia: dataRef },
  });
  if (existente) {
    throw new Error(
      `Já existe um caixa registrado para o dia ${dataRef} (operação sem troca de turno).`
    );
  }

  return db.caixaSessao.create({
    data: {
      dataReferencia: dataRef,
      operadorAbertura: input.operadorAbertura,
      status: "ABERTO",
      valorAbertura: roundMoney(input.valorAbertura),
      observacoes: input.observacoes || null,
    },
  });
}

export async function registrarMovimentoCaixaService(
  db: PrismaClient,
  input: {
    caixaSessaoId: string;
    tipo: "SANGRIA" | "SUPRIMENTO";
    valor: number;
    motivo: string;
  }
) {
  return db.$transaction(async (tx) => {
    const caixa = await tx.caixaSessao.findUniqueOrThrow({
      where: { id: input.caixaSessaoId },
    });
    if (caixa.status !== "ABERTO") {
      throw new Error("Este caixa já está fechado e não aceita novos movimentos.");
    }

    return tx.movimentoCaixa.create({
      data: {
        caixaSessaoId: caixa.id,
        tipo: input.tipo,
        valor: roundMoney(input.valor),
        motivo: input.motivo,
      },
    });
  });
}

export async function registrarDespesaService(
  db: PrismaClient,
  input: {
    descricao: string;
    categoria: string;
    valor: number;
    formaPagamento: string;
    saiuDoCaixa: boolean;
    statusPagamento?: "PAGO" | "PENDENTE";
    dataVencimentoIso?: string;
    dataDespesaIso?: string;
    observacoes?: string;
  }
) {
  const statusPagamento = input.statusPagamento ?? "PAGO";
  const saiuEfetivo = statusPagamento === "PAGO" ? input.saiuDoCaixa : false;
  const dataRef = input.dataDespesaIso || formatIsoDateLocal(new Date());
  const dataDespesa = input.dataDespesaIso
    ? parseIsoDateLocal(input.dataDespesaIso)
    : new Date();
  const dataVencimento = input.dataVencimentoIso
    ? parseIsoDateLocal(input.dataVencimentoIso)
    : null;
  const dataPagamento = statusPagamento === "PAGO" ? dataDespesa : null;

  return db.$transaction(async (tx) => {
    let caixaSessaoId: string | null = null;

    if (saiuEfetivo) {
      const caixaDia = await tx.caixaSessao.findUnique({
        where: { dataReferencia: dataRef },
      });
      if (!caixaDia || caixaDia.status !== "ABERTO") {
        throw new Error(
          `Para pagar despesa direto da gaveta em ${dataRef}, o caixa desse dia precisa estar ABERTO.`
        );
      }
      caixaSessaoId = caixaDia.id;
    }

    return tx.despesa.create({
      data: {
        descricao: input.descricao,
        categoria: input.categoria,
        valor: roundMoney(input.valor),
        formaPagamento: saiuEfetivo ? "DINHEIRO" : input.formaPagamento,
        statusPagamento,
        dataVencimento,
        dataPagamento,
        saiuDoCaixa: saiuEfetivo,
        caixaSessaoId,
        dataDespesa,
        observacoes: input.observacoes || null,
      },
    });
  });
}

export async function darBaixaDespesaService(
  db: PrismaClient,
  despesaId: string,
  saiuDoCaixa = false
) {
  return db.$transaction(async (tx) => {
    const despesa = await tx.despesa.findUniqueOrThrow({
      where: { id: despesaId },
    });
    if (despesa.statusPagamento === "PAGO") {
      throw new Error("Esta despesa já está marcada como paga.");
    }

    let caixaSessaoId: string | null = null;
    if (saiuDoCaixa) {
      const hojeRef = formatIsoDateLocal(new Date());
      const caixaHoje = await tx.caixaSessao.findUnique({
        where: { dataReferencia: hojeRef },
      });
      if (!caixaHoje || caixaHoje.status !== "ABERTO") {
        throw new Error(
          `Para baixar despesa pela gaveta hoje (${hojeRef}), o caixa de hoje precisa estar ABERTO.`
        );
      }
      caixaSessaoId = caixaHoje.id;
    }

    return tx.despesa.update({
      where: { id: despesaId },
      data: {
        statusPagamento: "PAGO",
        dataPagamento: new Date(),
        saiuDoCaixa,
        formaPagamento: saiuDoCaixa ? "DINHEIRO" : despesa.formaPagamento,
        caixaSessaoId,
      },
    });
  });
}

export async function excluirDespesaService(db: PrismaClient, despesaId: string) {
  return db.$transaction(async (tx) => {
    const despesa = await tx.despesa.findUniqueOrThrow({
      where: { id: despesaId },
      include: { caixaSessao: true },
    });

    if (despesa.status === "ESTORNADA") {
      throw new Error("Esta despesa já foi estornada.");
    }

    if (despesa.caixaSessao && despesa.caixaSessao.status === "FECHADO") {
      throw new Error(
        "Não é possível estornar uma despesa vinculada a um caixa já fechado."
      );
    }

    // Regra 4: não apaga movimentação/despesa; marca como ESTORNADA
    await tx.despesa.update({
      where: { id: despesaId },
      data: { status: "ESTORNADA" },
    });
  });
}

export async function fecharCaixaService(
  db: PrismaClient,
  input: {
    caixaSessaoId: string;
    operadorFechamento: string;
    valorContadoDinheiro: number;
    observacoes?: string;
  }
) {
  return db.$transaction(async (tx) => {
    const caixa = await tx.caixaSessao.findUniqueOrThrow({
      where: { id: input.caixaSessaoId },
      include: {
        movimentos: true,
        despesas: true,
      },
    });

    if (caixa.status === "FECHADO") {
      throw new Error("Este caixa já foi fechado.");
    }

    const { start, end } = getDayRangeSaoPaulo(caixa.dataReferencia);

    // Só vendas CONCLUIDA no BALCAO pagas em DINHEIRO entram na gaveta
    const vendasDinheiroRows = await tx.venda.findMany({
      where: {
        dataVenda: { gte: start, lte: end },
        status: "CONCLUIDA",
        canal: "BALCAO",
        formaPagamento: "DINHEIRO",
      },
      select: { valorTotal: true },
    });

    const vendasDinheiro = addMoney(
      0,
      ...vendasDinheiroRows.map((v) => v.valorTotal)
    );
    const suprimentos = addMoney(
      0,
      ...caixa.movimentos
        .filter((m) => m.tipo === "SUPRIMENTO")
        .map((m) => m.valor)
    );
    const sangrias = addMoney(
      0,
      ...caixa.movimentos
        .filter((m) => m.tipo === "SANGRIA")
        .map((m) => m.valor)
    );
    const despesasGaveta = addMoney(
      0,
      ...caixa.despesas
        .filter(
          (d) =>
            d.status !== "ESTORNADA" &&
            d.saiuDoCaixa &&
            d.statusPagamento !== "PENDENTE"
        )
        .map((d) => d.valor)
    );

    const esperado = calcularEsperadoGaveta({
      valorAbertura: caixa.valorAbertura,
      vendasDinheiro,
      suprimentos,
      sangrias,
      despesasGaveta,
    });
    const contado = roundMoney(input.valorContadoDinheiro);
    const diferenca = subMoney(contado, esperado);

    return tx.caixaSessao.update({
      where: { id: caixa.id },
      data: {
        status: "FECHADO",
        operadorFechamento: input.operadorFechamento,
        valorEsperadoDinheiro: esperado,
        valorContadoDinheiro: contado,
        diferencaDinheiro: diferenca,
        fechadoEm: new Date(),
        observacoes: input.observacoes || caixa.observacoes,
      },
    });
  });
}
