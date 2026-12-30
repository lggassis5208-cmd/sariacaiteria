import { prisma } from "@/lib/prisma";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { AppTopbar } from "@/components/layout/app-topbar";

export const dynamic = "force-dynamic";

export default async function ErpLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [insumos, produtos] = await Promise.all([
    prisma.insumo.findMany({
      where: { ativo: true },
      select: { estoqueAtual: true, estoqueMinimo: true },
    }),
    prisma.produto.findMany({
      where: { ativo: true },
      select: { estoqueAtual: true, estoqueMinimo: true },
    }),
  ]);

  const alertasCozinha = insumos.filter(
    (i) => i.estoqueAtual <= i.estoqueMinimo
  ).length;
  const alertasLoja = produtos.filter(
    (p) => p.estoqueAtual <= p.estoqueMinimo
  ).length;

  return (
    <div className="min-h-screen bg-[#F7F7F8]">
      <AppSidebar alertasCozinha={alertasCozinha} alertasLoja={alertasLoja} />
      <div className="lg:pl-60 flex min-h-screen flex-col">
        <AppTopbar totalAlertas={alertasCozinha + alertasLoja} />
        <main className="flex-1 p-4 sm:p-6 lg:p-7 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
