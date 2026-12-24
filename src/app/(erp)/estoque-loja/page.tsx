import { redirect } from "next/navigation";

export default function EstoqueLojaRedirectPage() {
  redirect("/estoque?aba=loja");
}
