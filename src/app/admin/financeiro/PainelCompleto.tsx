"use client";
import { useState, useEffect, useCallback } from "react";
import CardPaymentForm from "./CardPaymentForm";

const CATEGORIES = [
  { value: "estoque", label: "🛍️ Reposição de Estoque" },
  { value: "marketing", label: "📣 Marketing" },
  { value: "embalagem", label: "📦 Embalagem" },
  { value: "frete", label: "🚚 Frete" },
  { value: "cartao", label: "💳 Cartão / Taxa" },
  // lançada sozinha pelo sistema a cada venda no link ou no cartão; fica na
  // lista para ele poder corrigir ou lançar uma à mão quando precisar
  { value: "taxa_operadora", label: "💳 Taxa da operadora" },
  { value: "outros", label: "📋 Outros" },
];

const PAYMENTS = [
  { value: "pix", label: "Pix" },
  { value: "cartao_credito", label: "Cartão de Crédito" },
  { value: "cartao_debito", label: "Cartão de Débito" },
  { value: "boleto", label: "Boleto" },
  // Crediário do fornecedor (a Miss Blessed paga assim): entrada + parcelas
  // de 15 em 15 dias. Não é cartão, e era por isso que não fechava.
  { value: "quinzenal", label: "Parcelado quinzenal (app do fornecedor)" },
  { value: "dinheiro", label: "Dinheiro" },
];

function fmt(n: number) { return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }); }
function today() { return new Date().toISOString().split("T")[0]; }
function firstOfMonth() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-01`; }
function lastOfMonth() { const d = new Date(); const last = new Date(d.getFullYear(), d.getMonth()+1, 0); return last.toISOString().split("T")[0]; }

type Supplier = { id: string; name: string };
type Expense = { id: string; date: string; description: string; amount: number; category: string; paymentMethod: string; notes?: string; dueDate?: string | null; installments?: number; installmentNumber?: number; paidAt?: string | null; supplier?: { id: string; name: string } | null };
type Aporte = { id: string; amount: number; date: string; description?: string | null };

function nextMonthRange() {
  const d = new Date();
  const y = d.getMonth() === 11 ? d.getFullYear()+1 : d.getFullYear();
  const m = (d.getMonth()+1) % 12;
  const last = new Date(y, m+1, 0);
  return { from: `${y}-${String(m+1).padStart(2,"0")}-01`, to: `${y}-${String(m+1).padStart(2,"0")}-${String(last.getDate()).padStart(2,"0")}` };
}

/**
 * O painel financeiro inteiro, em abas.
 *
 * `apenas` faz ele desenhar UMA aba e esconder o proprio cabecalho e a
 * propria barra. E assim que a tela de Financeiro pendura "A pagar",
 * "Lancamentos", "Fluxo" e "Caixa" dentro da barra dela: sem isso haveria
 * duas barras de aba, uma dentro da outra, que foi a bagunca que ele
 * reclamou. Sem `apenas`, continua funcionando sozinho como antes.
 */
export default function PainelCompleto({ apenas }: { apenas?: "caixa" | "fluxo" | "vendas" | "lancamentos" | "cartao" } = {}) {
  const [tab, setTab] = useState<"caixa"|"fluxo"|"lancamentos"|"cartao"|"vendas">(apenas ?? "caixa");

  // ── CAIXA ──
  const [caixaFrom, setCaixaFrom] = useState(firstOfMonth());
  const [caixaTo, setCaixaTo] = useState(lastOfMonth());
  const [caixaReceitas, setCaixaReceitas] = useState(0);
  const [caixaDespesas, setCaixaDespesas] = useState(0);
  const [caixaAportes, setCaixaAportes] = useState<Aporte[]>([]);
  const [caixaAportesTotal, setCaixaAportesTotal] = useState(0);
  const [caixaSaldoTotal, setCaixaSaldoTotal] = useState(0);
  const [caixaData, setCaixaData] = useState<any>(null);
  const [loadingCaixa, setLoadingCaixa] = useState(true);
  const [corte, setCorte] = useState(() => {
    if (typeof window !== "undefined") return localStorage.getItem("caixa_corte") || "2026-06-01";
    return "2026-06-01";
  });
  const [editandoCorte, setEditandoCorte] = useState(false);
  const [showAporteForm, setShowAporteForm] = useState<"aporte"|"retirada"|null>(null);
  const [aporteForm, setAporteForm] = useState({ amount: "", date: today(), description: "" });
  const [savingAporte, setSavingAporte] = useState(false);

  // ── FLUXO DE CAIXA ──
  const [fluxoFrom, setFluxoFrom] = useState("2026-07-01");
  const [fluxoTo, setFluxoTo] = useState(lastOfMonth());
  const [fluxoData, setFluxoData] = useState<any>(null);
  const [loadingFluxo, setLoadingFluxo] = useState(false);
  const [fluxoFiltro, setFluxoFiltro] = useState<"todos"|"entrada"|"saida">("todos");
  const [showAberturaForm, setShowAberturaForm] = useState(false);
  const [aberturaForm, setAberturaForm] = useState({ amount: "490", date: "2026-07-01" });
  const [savingAbertura, setSavingAbertura] = useState(false);

  const saveAbertura = async () => {
    setSavingAbertura(true);
    await fetch("/api/admin/fluxo-caixa/abertura", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(aberturaForm) });
    setSavingAbertura(false);
    setShowAberturaForm(false);
    loadFluxo();
  };

  const loadFluxo = useCallback(async () => {
    setLoadingFluxo(true);
    const res = await fetch(`/api/admin/fluxo-caixa?from=${fluxoFrom}&to=${fluxoTo}`);
    if (res.ok) setFluxoData(await res.json());
    setLoadingFluxo(false);
  }, [fluxoFrom, fluxoTo]);

  useEffect(() => { if (tab === "fluxo") loadFluxo(); }, [tab, loadFluxo]);

  // ── VENDAS ──
  const [vendasFrom, setVendasFrom] = useState(firstOfMonth());
  const [vendasTo, setVendasTo] = useState(lastOfMonth());
  const [vendasTotal, setVendasTotal] = useState(0);
  const [vendidosPorMes, setVendidosPorMes] = useState<{ [key: string]: number }>({});
  const [loadingVendas, setLoadingVendas] = useState(true);

  const loadVendas = useCallback(async () => {
    setLoadingVendas(true);
    const res = await fetch(`/api/admin/vendas?from=${vendasFrom}&to=${vendasTo}`);
    if (res.ok) {
      const d = await res.json();
      setVendasTotal(d.total || 0);
      setVendidosPorMes(d.vendidosPorMes || {});
    }
    setLoadingVendas(false);
  }, [vendasFrom, vendasTo]);

  useEffect(() => { loadVendas(); }, [loadVendas]);

  /**
   * Despesas com a data no mês errado.
   *
   * O aviso só aparece quando há o que corrigir, e some sozinho depois. Um
   * botão de manutenção parado para sempre numa tela vira ruído, e ninguém
   * clica em ruído.
   */
  const [desalinhadas, setDesalinhadas] = useState<{ quantas: number; total: number } | null>(null);
  const [alinhando, setAlinhando] = useState(false);

  const verDesalinhadas = useCallback(async () => {
    const r = await fetch("/api/admin/despesas/alinhar");
    if (r.ok) { const d = await r.json(); setDesalinhadas(d.quantas > 0 ? d : null); }
  }, []);
  useEffect(() => { verDesalinhadas(); }, [verDesalinhadas]);

  const alinhar = async () => {
    setAlinhando(true);
    const r = await fetch("/api/admin/despesas/alinhar", { method: "POST" });
    if (r.ok) {
      const { corrigidas } = await r.json();
      alert(`${corrigidas} lançamento(s) movido(s) para o mês da cobrança. Nenhum valor foi alterado.`);
      setDesalinhadas(null);
      // os números da tela mudam junto
      loadCaixa(); loadDadosMensais(); loadExpenses();
    }
    setAlinhando(false);
  };

  // ── DADOS MENSAIS ──
  const [dadosMensais, setDadosMensais] = useState<{ [key: string]: { receitas: number; despesas: number } }>({});
  const [loadingMensais, setLoadingMensais] = useState(true);

  const loadDadosMensais = useCallback(async () => {
    setLoadingMensais(true);
    const res = await fetch("/api/admin/caixa/mensal");
    if (res.ok) {
      const d = await res.json();
      setDadosMensais(d.meses || {});
    }
    setLoadingMensais(false);
  }, []);

  useEffect(() => { loadDadosMensais(); }, [loadDadosMensais]);

  const loadCaixa = useCallback(async () => {
    setLoadingCaixa(true);
    const [recRes, despRes, aporteRes, totalRes] = await Promise.all([
      fetch(`/api/admin/caixa?from=${caixaFrom}&to=${caixaTo}`),
      fetch(`/api/admin/despesas?from=${caixaFrom}&to=${caixaTo}`),
      fetch(`/api/admin/aportes?from=${caixaFrom}&to=${caixaTo}`),
      fetch(`/api/admin/caixa/saldo?from=${corte}`),
    ]);
    if (recRes.ok) { const d = await recRes.json(); setCaixaReceitas(d.total || 0); }
    if (despRes.ok) { const d = await despRes.json(); setCaixaDespesas(d.total || 0); }
    if (aporteRes.ok) { const d = await aporteRes.json(); setCaixaAportes(d.aportes); setCaixaAportesTotal(d.total); }
    if (totalRes.ok) { const d = await totalRes.json(); setCaixaSaldoTotal(d.caixa); setCaixaData(d); }
    setLoadingCaixa(false);
  }, [caixaFrom, caixaTo, corte]);

  useEffect(() => { loadCaixa(); }, [loadCaixa]);

  const saveAporte = async () => {
    if (!aporteForm.amount || !aporteForm.date) return;
    setSavingAporte(true);
    const isRetirada = showAporteForm === "retirada";
    const amount = isRetirada ? -Math.abs(parseFloat(aporteForm.amount)) : Math.abs(parseFloat(aporteForm.amount));
    await fetch("/api/admin/aportes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...aporteForm, amount }) });
    setSavingAporte(false);
    setShowAporteForm(null);
    setAporteForm({ amount: "", date: today(), description: "" });
    loadCaixa();
  };

  const deleteAporte = async (id: string) => {
    if (!confirm("Excluir aporte?")) return;
    await fetch("/api/admin/aportes", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) });
    loadCaixa();
  };

  // ── LANÇAMENTOS ──
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  // editor de UMA parcela (aba "a pagar") — não mexe nas irmãs do mesmo grupo
  const [parcelaEdit, setParcelaEdit] = useState<Expense | null>(null);
  const [parcelaForm, setParcelaForm] = useState({ dueDate: "", amount: "" });
  const [parcelaErro, setParcelaErro] = useState("");
  const [salvandoParcela, setSalvandoParcela] = useState(false);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [from, setFrom] = useState(firstOfMonth());
  const [to, setTo] = useState(today());
  const [filterSupplier, setFilterSupplier] = useState("");
  const [filterCategory, setFilterCategory] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState({ date: today(), description: "", amount: "", category: "outros", paymentMethod: "pix", supplierId: "", notes: "", installments: "1", dueDate: "", modo: "parcelado", entrada: "" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [showSupplierForm, setShowSupplierForm] = useState(false);
  const [newSupplierName, setNewSupplierName] = useState("");

  const loadExpenses = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    if (filterSupplier) params.set("supplierId", filterSupplier);
    if (filterCategory) params.set("category", filterCategory);
    const res = await fetch(`/api/admin/despesas?${params}`);
    if (res.ok) { const data = await res.json(); setExpenses(data.expenses); setTotal(data.total); }
    setLoading(false);
  }, [from, to, filterSupplier, filterCategory]);

  // ── CARTÃO ──
  const nowDate = new Date();
  const nextM = new Date(nowDate.getFullYear(), nowDate.getMonth()+1, 1);
  const [cardMonth, setCardMonth] = useState(`${nextM.getFullYear()}-${String(nextM.getMonth()+1).padStart(2,"0")}`);
  const cardFrom = `${cardMonth}-01`;
  const cardTo = (() => { const [y, m] = cardMonth.split("-").map(Number); return `${y}-${String(m).padStart(2,"0")}-${new Date(y, m, 0).getDate()}`; })();
  const [cardSupplier, setCardSupplier] = useState("");
  /*
   * Cada parcela com data e valor próprios.
   *
   * Os dados reais da Miss Blessed desmentiram a fórmula: 29/11, 16/12,
   * 30/12, 13/01 — intervalos de 17, 14 e 14 dias. A primeira e a última
   * caem na grade de 15; as do meio, não. E 4 x 254,30 dá 1017,20 numa
   * compra de 1017,22: dois centavos que divisão nenhuma põe no lugar certo.
   * O padrão real é de 14 em 14 dias, sempre no mesmo dia da semana (as duas
   * compras caem em quarta). Com isso o palpite acerta as datas; o que ainda
   * precisa de mão é o centavo e a parcela que ele pagou adiantado.
   */
  const [linhasDaParcela, setLinhasDaParcela] = useState<{ dueDate: string; amount: string }[]>([]);
  const [cardExpenses, setCardExpenses] = useState<Expense[]>([]);
  const [cardTotal, setCardTotal] = useState(0);

  const loadCardExpenses = useCallback(async () => {
    const params = new URLSearchParams({ cartao: "1", from: cardFrom, to: cardTo });
    if (cardSupplier) params.set("supplierId", cardSupplier);
    const res = await fetch(`/api/admin/despesas?${params}`);
    if (res.ok) {
      const data = await res.json();
      setCardExpenses(data.expenses);
      // Cada linha JÁ guarda o valor da sua parcela. Dividir de novo por
      // `installments` mostrava a parcela dividida pelo número de parcelas:
      // uma compra de R$ 113,48 em 12x aparecia como R$ 0,79 por linha.
      const t = data.expenses.reduce((s: number, e: Expense) => s + e.amount, 0);
      setCardTotal(t);
    }
  }, [cardFrom, cardTo, cardSupplier]);

  useEffect(() => { if (tab === "lancamentos") { loadExpenses(); if (suppliers.length === 0) fetch("/api/admin/fornecedores").then(r => r.json()).then(setSuppliers); } }, [tab, loadExpenses]);
  useEffect(() => {
    if (tab !== "cartao") return;
    loadCardExpenses();
    // a lista de fornecedores só era buscada na aba de lançamentos; sem isto
    // o filtro daqui abriria vazio
    if (suppliers.length === 0) {
      fetch("/api/admin/fornecedores").then(r => r.json())
        .then(d => setSuppliers(d.suppliers || d || [])).catch(() => {});
    }
  }, [tab, loadCardExpenses, suppliers.length]);

  useEffect(() => {
    if (form.paymentMethod !== "quinzenal") { setLinhasDaParcela([]); return; }
    const n = parseInt(form.installments) || 1;
    const total = parseFloat((form.amount || "0").replace(",", ".")) || 0;
    const ent = parseFloat((form.entrada || "0").replace(",", ".")) || 0;
    const base = Math.max(0, total - ent);
    const cada = n > 0 ? Math.round((base / n) * 100) / 100 : 0;
    const inicio = form.dueDate && form.dueDate.length === 10 ? new Date(form.dueDate + "T12:00:00Z") : null;
    setLinhasDaParcela(Array.from({ length: n }, (_, i) => {
      const d = inicio ? new Date(inicio.getTime() + i * 14 * 86400000) : null;
      const valor = i === n - 1 ? Math.round((base - cada * (n - 1)) * 100) / 100 : cada;
      return { dueDate: d ? d.toISOString().slice(0, 10) : "", amount: base > 0 ? valor.toFixed(2) : "" };
    }));
  }, [form.paymentMethod, form.installments, form.amount, form.entrada, form.dueDate]);

  /*
   * MARCAR A PARCELA COMO PAGA. Não apaga a linha: o gasto aconteceu e
   * precisa continuar somando nos relatórios do mês. O que muda é deixar de
   * ser cobrança futura.
   */
  const marcarPaga = async (e: Expense, paga: boolean) => {
    await fetch(`/api/admin/despesas/${e.id}/parcela`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ paid: paga }),
    });
    loadCardExpenses();
  };

  // ── quitar em massa as contas antigas ──
  const [quitarAte, setQuitarAte] = useState("2026-12-01");
  const [previa, setPrevia] = useState<{ quantas: number; total: number } | null>(null);
  const [quitando, setQuitando] = useState(false);
  const [recadoQuitar, setRecadoQuitar] = useState("");

  /*
   * A PRÉVIA VEM ANTES DO BOTÃO DE CONFIRMAR, e não é enfeite: um dia errado
   * no campo da data marcaria meio ano de contas como pagas de uma vez, e
   * desfazer seria clicar uma a uma. Ver "37 linhas, R$ 12.480,00" antes
   * deixa o erro de digitação aparecer enquanto ainda dá para voltar.
   */
  /*
   * NÃO LIMPA O RECADO AQUI. Esta função é chamada logo depois de marcar, para
   * a prévia voltar a zero — e limpando o recado ela apagava o "37 contas
   * marcadas" no mesmo instante em que ele aparecia. Quem limpa é a troca da
   * data, que é quando a mensagem realmente deixa de valer.
   */
  const verPrevia = useCallback(async () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(quitarAte)) { setPrevia(null); return; }
    const r = await fetch(`/api/admin/despesas/quitar-ate?ate=${quitarAte}`);
    setPrevia(r.ok ? await r.json() : null);
  }, [quitarAte]);

  useEffect(() => { if (tab === "cartao") verPrevia(); }, [tab, verPrevia]);

  const confirmarQuitacao = async () => {
    if (!previa || previa.quantas === 0) return;
    const quando = quitarAte.split("-").reverse().join("/");
    if (!confirm(`Marcar ${previa.quantas} conta(s) como pagas, com vencimento até ${quando}? Somam ${fmt(previa.total)}.`)) return;
    setQuitando(true);
    const r = await fetch("/api/admin/despesas/quitar-ate", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ate: quitarAte }),
    });
    setQuitando(false);
    if (!r.ok) { setRecadoQuitar("Não consegui marcar. Tenta de novo."); return; }
    const { marcadas } = await r.json();
    setRecadoQuitar(`${marcadas} conta(s) marcada(s) como paga(s).`);
    verPrevia();
    loadCardExpenses();
  };

  const abrirParcela = (e: Expense) => {
    setParcelaEdit(e);
    setParcelaForm({
      dueDate: (e.dueDate || e.date).substring(0, 10),
      amount: String(e.amount).replace(".", ","),
    });
    setParcelaErro("");
  };

  /*
   * Acrescentar uma parcela que faltou. Ele lançou uma compra com entrada +
   * 3, mas no aplicativo do fornecedor a entrada já é a primeira das quatro:
   * faltava uma linha para fechar com o extrato. Sem isto, a saída seria
   * apagar a compra e relançar — perdendo as parcelas já marcadas como pagas.
   */
  const adicionarParcela = async () => {
    if (!parcelaEdit) return;
    const valor = parseFloat(parcelaForm.amount.replace(/\./g, "").replace(",", "."));
    if (!isFinite(valor) || valor <= 0) { setParcelaErro("Informe o valor da parcela nova."); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(parcelaForm.dueDate)) { setParcelaErro("Informe a data da parcela nova."); return; }
    setSalvandoParcela(true); setParcelaErro("");
    const r = await fetch(`/api/admin/despesas/${parcelaEdit.id}/parcela`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dueDate: parcelaForm.dueDate, amount: valor }),
    });
    setSalvandoParcela(false);
    if (!r.ok) { setParcelaErro((await r.json().catch(() => ({}))).error || "Não consegui acrescentar."); return; }
    setParcelaEdit(null);
    loadCardExpenses();
  };

  const excluirParcela = async () => {
    if (!parcelaEdit) return;
    if (!confirm("Apagar só esta parcela? As outras da mesma compra continuam.")) return;
    setSalvandoParcela(true); setParcelaErro("");
    const r = await fetch(`/api/admin/despesas/${parcelaEdit.id}/parcela`, { method: "DELETE" });
    setSalvandoParcela(false);
    if (!r.ok) { setParcelaErro((await r.json().catch(() => ({}))).error || "Não consegui apagar."); return; }
    setParcelaEdit(null);
    loadCardExpenses();
  };

  const salvarParcela = async () => {
    if (!parcelaEdit) return;
    const valor = parseFloat(parcelaForm.amount.replace(/\./g, "").replace(",", "."));
    if (!isFinite(valor) || valor <= 0) { setParcelaErro("O valor precisa ser maior que zero."); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(parcelaForm.dueDate)) { setParcelaErro("Informe a data do vencimento."); return; }
    setSalvandoParcela(true); setParcelaErro("");
    const r = await fetch(`/api/admin/despesas/${parcelaEdit.id}/parcela`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dueDate: parcelaForm.dueDate, amount: valor }),
    });
    setSalvandoParcela(false);
    if (!r.ok) { setParcelaErro((await r.json().catch(() => ({}))).error || "Não consegui salvar."); return; }
    setParcelaEdit(null);
    loadCardExpenses();
  };

  const openNew = () => { setEditId(null); setForm({ date: today(), description: "", amount: "", category: "outros", paymentMethod: "pix", supplierId: "", notes: "", installments: "1", dueDate: "", modo: "parcelado", entrada: "" }); setError(""); setShowForm(true); };
  const openEdit = (e: Expense) => { setEditId(e.id); setForm({ date: e.date.split("T")[0], description: e.description, amount: String(e.amount), category: e.category, paymentMethod: e.paymentMethod, supplierId: e.supplier?.id || "", notes: e.notes || "", installments: String(e.installments || 1), dueDate: e.dueDate ? e.dueDate.substring(0,7) : "", modo: "parcelado", entrada: "" }); setError(""); setShowForm(true); };

  const handleSave = async () => {
    if (!form.description.trim()) { setError("Informe a descrição."); return; }
    const amt = parseFloat(form.amount.replace(",", "."));
    if (!amt || amt <= 0) { setError("Informe um valor válido."); return; }
    const isCard = form.paymentMethod === "cartao_credito";
    const isQuinzenal = form.paymentMethod === "quinzenal";
    const parcelas = parseInt(form.installments) || 1;
    if (isCard && parcelas > 1 && !form.dueDate) { setError(form.modo === "recorrente" ? "Informe o mês da 1ª cobrança." : "Informe o mês da 1ª parcela."); return; }
    if (isQuinzenal && parcelas > 1 && !form.dueDate) { setError("Informe a data da 1ª parcela."); return; }
    const entradaNum = isQuinzenal ? parseFloat((form.entrada || "0").replace(",", ".")) || 0 : 0;
    setSaving(true); setError("");
    const url = editId ? `/api/admin/despesas/${editId}` : "/api/admin/despesas";
    const res = await fetch(url, { method: editId ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, amount: amt, installments: parcelas, entrada: entradaNum,
        parcelas: isQuinzenal ? linhasDaParcela.map(l => ({ dueDate: l.dueDate, amount: parseFloat((l.amount || "0").replace(",", ".")) || 0 })) : undefined, modo: isCard ? form.modo : "parcelado" }) });
    setSaving(false);
    if (res.ok) { setShowForm(false); loadExpenses(); } else { const d = await res.json(); setError(d.error || "Erro ao salvar."); }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Excluir esta despesa?")) return;
    await fetch(`/api/admin/despesas/${id}`, { method: "DELETE" });
    loadExpenses();
  };

  const handleAddSupplier = async () => {
    if (!newSupplierName.trim()) return;
    const res = await fetch("/api/admin/fornecedores", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: newSupplierName.trim() }) });
    if (res.ok) { const s = await res.json(); await fetch("/api/admin/fornecedores").then(r => r.json()).then(setSuppliers); setForm(f => ({ ...f, supplierId: s.id })); setNewSupplierName(""); setShowSupplierForm(false); }
  };

  const catLabel = (v: string) => CATEGORIES.find(c => c.value === v)?.label || v;
  const payLabel = (v: string) => PAYMENTS.find(p => p.value === v)?.label || v;

  const byCategory = CATEGORIES.map(c => ({ ...c, total: expenses.filter(e => e.category === c.value).reduce((s, e) => s + e.amount, 0) })).filter(c => c.total > 0).sort((a, b) => b.total - a.total);
  const maxCat = byCategory[0]?.total || 1;

  const inp = (style?: object) => ({ width: "100%", padding: "0.6rem 0.875rem", border: "1px solid rgba(140,100,20,0.25)", borderRadius: "0.625rem", fontSize: "0.875rem", backgroundColor: "#FAF6EE", outline: "none", boxSizing: "border-box" as const, ...style });
  const saldoPeriodo = caixaReceitas + caixaAportesTotal - caixaDespesas;

  const MESES = ["Jan","Fev","Mar","Abr","Mai","Jun","Jul","Ago","Set","Out","Nov","Dez"];

  /*
   * O número que importa é o que AINDA FALTA SAIR do caixa. O total do mês
   * continua visível ao lado, porque é ele que bate com a fatura do
   * fornecedor; mas quem decide quanto separar é o em aberto.
   */
  const cardPago = cardExpenses.filter(e => e.paidAt).reduce((soma, e) => soma + e.amount, 0);
  const cardEmAberto = cardExpenses.filter(e => !e.paidAt).reduce((soma, e) => soma + e.amount, 0);

  return (
    <div style={apenas ? {} : { maxWidth: 1200, margin: "0 auto", padding: "2rem 1.25rem", backgroundColor: "#FAF6EE", minHeight: "100vh" }}>

      {/* Header — some quando esta embutido numa aba da tela de Financeiro */}
      {!apenas && (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "1.5rem", flexWrap: "wrap", gap: "1rem" }}>
        <div>
          <h1 style={{ color: "#1a1510", fontSize: "1.75rem", fontWeight: 900 }}>💳 Financeiro</h1>
          <p style={{ color: "#9a8060", fontSize: "0.85rem", marginTop: "0.2rem" }}>Caixa, lançamentos e cartão de crédito</p>
        </div>
        {tab === "lancamentos" && (
          <div style={{ display: "flex", gap: "0.75rem" }}>
            <a href="/admin/fornecedores" style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem", backgroundColor: "#fff", border: "1px solid rgba(184,137,26,0.3)", color: "#b8891a", fontWeight: 700, fontSize: "0.8rem", padding: "0.5rem 1rem", borderRadius: "0.625rem", textDecoration: "none" }}>🏭 Fornecedores</a>
            <button onClick={openNew} data-acao="nova-despesa" style={{ backgroundColor: "#b8891a", color: "#fff", fontWeight: 700, fontSize: "0.875rem", padding: "0.6rem 1.25rem", borderRadius: "0.75rem", border: "none", cursor: "pointer" }}>+ Nova Despesa</button>
          </div>
        )}
      </div>
      )}

      {/* Embutido: o botao de nova despesa continua precisando existir */}
      {apenas === "lancamentos" && (
        <div style={{ display: "flex", gap: "0.75rem", justifyContent: "flex-end", marginBottom: "1rem" }}>
          <a href="/admin/fornecedores" style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem", backgroundColor: "#fff", border: "1px solid rgba(184,137,26,0.3)", color: "#b8891a", fontWeight: 700, fontSize: "0.8rem", padding: "0.5rem 1rem", borderRadius: "0.625rem", textDecoration: "none" }}>🏭 Fornecedores</a>
          <button onClick={openNew} data-acao="nova-despesa" style={{ backgroundColor: "#b8891a", color: "#fff", fontWeight: 700, fontSize: "0.875rem", padding: "0.6rem 1.25rem", borderRadius: "0.75rem", border: "none", cursor: "pointer" }}>+ Nova Despesa</button>
        </div>
      )}

      {desalinhadas && (
        <div style={{ backgroundColor: "#fff8e1", border: "1px solid rgba(184,137,26,0.45)", borderRadius: "0.875rem", padding: "1rem 1.25rem", marginBottom: "1.25rem", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "1rem", flexWrap: "wrap" }}>
          <div style={{ color: "#5a4a2a", fontSize: "0.85rem", lineHeight: 1.6, maxWidth: 680 }}>
            <strong>{desalinhadas.quantas} lançamento(s)</strong> estão somados no mês em que foram
            cadastrados, e não no mês em que são cobrados — é o que fazia uma assinatura mensal
            aparecer multiplicada num mês só. Dá para mover todos para o mês certo.
            <br />
            <span style={{ color: "#9a8060", fontSize: "0.78rem" }}>
              Só a data muda. Nenhum valor é alterado, somado ou apagado.
            </span>
          </div>
          <button onClick={alinhar} disabled={alinhando}
            style={{ backgroundColor: "#b8891a", color: "#fff", fontWeight: 800, fontSize: "0.82rem", padding: "0.6rem 1.2rem", borderRadius: "0.7rem", border: "none", cursor: alinhando ? "wait" : "pointer", whiteSpace: "nowrap" }}>
            {alinhando ? "corrigindo…" : "Corrigir os meses"}
          </button>
        </div>
      )}

      {/* Abas — a tela de Financeiro ja tem a dela quando isto esta embutido */}
      {!apenas && (
      <div style={{ display: "flex", gap: "0.25rem", marginBottom: "1.5rem", borderBottom: "2px solid rgba(140,100,20,0.1)" }}>
        {[{ key: "caixa", label: "💰 Caixa" }, { key: "fluxo", label: "📈 Fluxo de Caixa" }, { key: "vendas", label: "📊 Vendas" }, { key: "lancamentos", label: "📋 Lançamentos" }, { key: "cartao", label: "💳 A pagar" }].map(t => (
          <button key={t.key} data-aba={t.key} onClick={() => setTab(t.key as any)}
            style={{ padding: "0.6rem 1.25rem", border: "none", borderBottom: `3px solid ${tab === t.key ? "#b8891a" : "transparent"}`, backgroundColor: "transparent", fontWeight: 700, fontSize: "0.875rem", color: tab === t.key ? "#b8891a" : "#9a8060", cursor: "pointer", marginBottom: "-2px" }}>
            {t.label}
          </button>
        ))}
      </div>
      )}

      {/* ══ ABA FLUXO DE CAIXA ══ */}
      {tab === "fluxo" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>

          {/* Banner saldo de abertura */}
          {fluxoData?.abertura ? (
            <div style={{ backgroundColor: "#fff8e1", border: "1px solid rgba(184,137,26,0.3)", borderRadius: "0.875rem", padding: "0.875rem 1.25rem", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem" }}>
              <span style={{ fontSize: "0.82rem", color: "#5a4a2a" }}>
                📌 Saldo de abertura: <strong>{fmt(fluxoData.abertura.amount)}</strong> em {new Date(fluxoData.abertura.date + "T00:00:00").toLocaleDateString("pt-BR")}
              </span>
              <button onClick={() => { setAberturaForm({ amount: String(fluxoData.abertura.amount), date: fluxoData.abertura.date }); setShowAberturaForm(true); }} style={{ background: "none", border: "none", color: "#b8891a", fontWeight: 700, fontSize: "0.78rem", cursor: "pointer", textDecoration: "underline" }}>alterar</button>
            </div>
          ) : (
            <div style={{ backgroundColor: "#fff8e1", border: "1px dashed rgba(184,137,26,0.4)", borderRadius: "0.875rem", padding: "0.875rem 1.25rem", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem" }}>
              <span style={{ fontSize: "0.82rem", color: "#7a6030" }}>📌 Defina um saldo de abertura para partir de um valor inicial correto</span>
              <button onClick={() => setShowAberturaForm(true)} style={{ backgroundColor: "#b8891a", color: "#fff", border: "none", borderRadius: "0.5rem", padding: "0.4rem 0.875rem", fontWeight: 700, fontSize: "0.78rem", cursor: "pointer" }}>Definir saldo inicial</button>
            </div>
          )}

          {/* Form saldo de abertura */}
          {showAberturaForm && (
            <div style={{ backgroundColor: "#fff", border: "1px solid rgba(184,137,26,0.3)", borderRadius: "1rem", padding: "1.25rem", display: "flex", gap: "0.75rem", flexWrap: "wrap", alignItems: "flex-end" }}>
              <div><label style={{ fontSize: "0.75rem", fontWeight: 700, color: "#5a4a2a", display: "block", marginBottom: "0.3rem" }}>Valor inicial (R$)</label><input type="number" value={aberturaForm.amount} onChange={e => setAberturaForm(f => ({ ...f, amount: e.target.value }))} style={inp({ width: 160 })} /></div>
              <div><label style={{ fontSize: "0.75rem", fontWeight: 700, color: "#5a4a2a", display: "block", marginBottom: "0.3rem" }}>Data de abertura</label><input type="date" value={aberturaForm.date} onChange={e => setAberturaForm(f => ({ ...f, date: e.target.value }))} style={inp({ width: 160 })} /></div>
              <button onClick={saveAbertura} disabled={savingAbertura} style={{ backgroundColor: "#b8891a", color: "#fff", border: "none", borderRadius: "0.625rem", padding: "0.6rem 1.25rem", fontWeight: 700, cursor: "pointer" }}>{savingAbertura ? "Salvando..." : "Salvar"}</button>
              <button onClick={() => setShowAberturaForm(false)} style={{ backgroundColor: "#FAF6EE", border: "1px solid rgba(140,100,20,0.2)", color: "#9a8060", borderRadius: "0.625rem", padding: "0.6rem 1rem", fontWeight: 700, cursor: "pointer" }}>Cancelar</button>
            </div>
          )}

          {/* Filtros */}
          <div style={{ backgroundColor: "#fff", border: "1px solid rgba(140,100,20,0.1)", borderRadius: "1rem", padding: "1rem 1.25rem", display: "flex", gap: "0.75rem", flexWrap: "wrap", alignItems: "flex-end" }}>
            <div><label style={{ fontSize: "0.7rem", fontWeight: 700, color: "#9a8060", display: "block", marginBottom: "0.3rem" }}>DE</label><input type="date" value={fluxoFrom} onChange={e => setFluxoFrom(e.target.value)} style={inp({ width: 160 })} /></div>
            <div><label style={{ fontSize: "0.7rem", fontWeight: 700, color: "#9a8060", display: "block", marginBottom: "0.3rem" }}>ATÉ</label><input type="date" value={fluxoTo} onChange={e => setFluxoTo(e.target.value)} style={inp({ width: 160 })} /></div>
            <div style={{ display: "flex", gap: "0.4rem" }}>
              {[
                { label: "Desde abertura", fn: () => { setFluxoFrom(fluxoData?.abertura?.date || "2026-07-01"); setFluxoTo(lastOfMonth()); } },
                { label: "Este mês", fn: () => { setFluxoFrom(firstOfMonth()); setFluxoTo(lastOfMonth()); } },
              ].map(b => (
                <button key={b.label} onClick={b.fn} style={{ backgroundColor: "#FAF6EE", border: "1px solid rgba(140,100,20,0.2)", color: "#7a6030", fontWeight: 700, fontSize: "0.78rem", padding: "0.5rem 0.875rem", borderRadius: "0.5rem", cursor: "pointer" }}>{b.label}</button>
              ))}
            </div>
            <button onClick={loadFluxo} style={{ backgroundColor: "#b8891a", color: "#fff", fontWeight: 700, fontSize: "0.8rem", padding: "0.6rem 1.25rem", borderRadius: "0.625rem", border: "none", cursor: "pointer" }}>Filtrar</button>
          </div>

          {loadingFluxo && <div style={{ textAlign: "center", padding: "2rem", color: "#b8a080" }}>Carregando extrato...</div>}

          {fluxoData && !loadingFluxo && (
            <>
              {/* Cards resumo */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: "1rem" }}>
                <div style={{ backgroundColor: "#e8f5e9", borderRadius: "1rem", padding: "1.25rem" }}>
                  <div style={{ fontSize: "0.72rem", fontWeight: 700, color: "#2e7d32", marginBottom: "0.25rem" }}>SALDO ANTERIOR AO PERÍODO</div>
                  <div style={{ fontSize: "1.4rem", fontWeight: 900, color: fluxoData.saldoAnterior >= 0 ? "#2e7d32" : "#c04040" }}>{fmt(fluxoData.saldoAnterior)}</div>
                </div>
                <div style={{ backgroundColor: "#e3f2fd", borderRadius: "1rem", padding: "1.25rem" }}>
                  <div style={{ fontSize: "0.72rem", fontWeight: 700, color: "#1565c0", marginBottom: "0.25rem" }}>ENTRADAS NO PERÍODO</div>
                  <div style={{ fontSize: "1.4rem", fontWeight: 900, color: "#1565c0" }}>+{fmt(fluxoData.totalEntradas)}</div>
                </div>
                <div style={{ backgroundColor: "#fee8e8", borderRadius: "1rem", padding: "1.25rem" }}>
                  <div style={{ fontSize: "0.72rem", fontWeight: 700, color: "#c04040", marginBottom: "0.25rem" }}>SAÍDAS NO PERÍODO</div>
                  <div style={{ fontSize: "1.4rem", fontWeight: 900, color: "#c04040" }}>-{fmt(fluxoData.totalSaidas)}</div>
                </div>
                <div style={{ backgroundColor: fluxoData.saldoFinal >= 0 ? "#f0fdf4" : "#fee8e8", border: `2px solid ${fluxoData.saldoFinal >= 0 ? "#4aff7a" : "#c04040"}`, borderRadius: "1rem", padding: "1.25rem" }}>
                  <div style={{ fontSize: "0.72rem", fontWeight: 700, color: "#9a8060", marginBottom: "0.25rem" }}>SALDO EM CAIXA AGORA</div>
                  <div style={{ fontSize: "1.6rem", fontWeight: 900, color: fluxoData.saldoFinal >= 0 ? "#2e7d32" : "#c04040" }}>{fmt(fluxoData.saldoFinal)}</div>
                </div>
              </div>

              {/* Filtro tipo */}
              <div style={{ display: "flex", gap: "0.5rem" }}>
                {(["todos", "entrada", "saida"] as const).map(f => (
                  <button key={f} onClick={() => setFluxoFiltro(f)}
                    style={{ padding: "0.4rem 1rem", borderRadius: "999px", fontWeight: 700, fontSize: "0.8rem", cursor: "pointer", border: "1px solid", borderColor: fluxoFiltro === f ? "#b8891a" : "rgba(140,100,20,0.2)", backgroundColor: fluxoFiltro === f ? "#b8891a" : "#fff", color: fluxoFiltro === f ? "#fff" : "#9a8060" }}>
                    {f === "todos" ? "Todos" : f === "entrada" ? "✅ Entradas" : "❌ Saídas"}
                  </button>
                ))}
              </div>

              {/* Extrato */}
              <div style={{ backgroundColor: "#fff", border: "1px solid rgba(140,100,20,0.1)", borderRadius: "1rem", overflow: "hidden" }}>
                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.875rem" }}>
                    <thead>
                      <tr style={{ backgroundColor: "#FAF6EE" }}>
                        {["Data", "Descrição", "Tipo", "Valor", "Saldo"].map(h => (
                          <th key={h} style={{ textAlign: "left", padding: "0.875rem 1rem", color: "#9a8060", fontWeight: 700, fontSize: "0.75rem", borderBottom: "1px solid rgba(140,100,20,0.1)", whiteSpace: "nowrap" }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {/* Linha de saldo anterior */}
                      <tr style={{ backgroundColor: "#FDFAF4", borderBottom: "2px solid rgba(140,100,20,0.15)" }}>
                        <td style={{ padding: "0.75rem 1rem", color: "#9a8060", fontSize: "0.8rem" }}>—</td>
                        <td colSpan={2} style={{ padding: "0.75rem 1rem", color: "#5a4a2a", fontWeight: 700, fontSize: "0.82rem", fontStyle: "italic" }}>Saldo anterior ao período</td>
                        <td style={{ padding: "0.75rem 1rem" }} />
                        <td style={{ padding: "0.75rem 1rem", fontWeight: 900, color: fluxoData.saldoAnterior >= 0 ? "#2e7d32" : "#c04040", fontSize: "0.9rem", whiteSpace: "nowrap" }}>{fmt(fluxoData.saldoAnterior)}</td>
                      </tr>

                      {fluxoData.extrato
                        .filter((m: any) => fluxoFiltro === "todos" || m.tipo === fluxoFiltro)
                        .map((m: any, i: number) => {
                          const catLabels: Record<string, string> = {
                            venda: "💰 Venda", aporte: m.tipo === "entrada" ? "💉 Aporte" : "💸 Retirada",
                            estoque: "🛍️ Estoque", marketing: "📣 Marketing", embalagem: "📦 Embalagem",
                            frete: "🚚 Frete", cartao: "💳 Cartão", outros: "📋 Outros",
                          };
                          return (
                            <tr key={m.id} style={{ borderBottom: "1px solid rgba(140,100,20,0.05)", backgroundColor: i % 2 === 0 ? "#fff" : "#FDFAF4" }}>
                              <td style={{ padding: "0.75rem 1rem", color: "#9a8060", fontSize: "0.8rem", whiteSpace: "nowrap" }}>
                                {new Date(m.date).toLocaleDateString("pt-BR")}
                              </td>
                              <td style={{ padding: "0.75rem 1rem", color: "#1a1510", fontWeight: 500, maxWidth: 320 }}>
                                <span style={{ fontSize: "0.875rem" }}>{m.description}</span>
                              </td>
                              <td style={{ padding: "0.75rem 1rem" }}>
                                <span style={{ fontSize: "0.72rem", fontWeight: 700, padding: "0.2rem 0.6rem", borderRadius: 999, whiteSpace: "nowrap", backgroundColor: m.tipo === "entrada" ? "#e3f2fd" : "#fee8e8", color: m.tipo === "entrada" ? "#1565c0" : "#c04040" }}>
                                  {catLabels[m.categoria] || m.categoria}
                                </span>
                              </td>
                              <td style={{ padding: "0.75rem 1rem", fontWeight: 700, color: m.tipo === "entrada" ? "#2e7d32" : "#c04040", whiteSpace: "nowrap", fontSize: "0.9rem" }}>
                                {m.tipo === "entrada" ? "+" : "-"}{fmt(m.valor)}
                              </td>
                              <td style={{ padding: "0.75rem 1rem", fontWeight: 800, color: m.saldo >= 0 ? "#1a1510" : "#c04040", whiteSpace: "nowrap", fontSize: "0.9rem" }}>
                                {fmt(m.saldo)}
                              </td>
                            </tr>
                          );
                        })}
                      {fluxoData.extrato.length === 0 && (
                        <tr><td colSpan={5} style={{ textAlign: "center", padding: "2rem", color: "#b8a080" }}>Nenhuma movimentação no período.</td></tr>
                      )}
                    </tbody>
                    <tfoot>
                      <tr style={{ backgroundColor: "#FAF6EE", borderTop: "2px solid rgba(140,100,20,0.15)" }}>
                        <td colSpan={3} style={{ padding: "1rem", fontWeight: 800, color: "#1a1510" }}>Saldo Final</td>
                        <td style={{ padding: "1rem", fontWeight: 700, color: "#2e7d32" }}>+{fmt(fluxoData.totalEntradas)} &nbsp; <span style={{ color: "#c04040" }}>-{fmt(fluxoData.totalSaidas)}</span></td>
                        <td style={{ padding: "1rem", fontWeight: 900, fontSize: "1.1rem", color: fluxoData.saldoFinal >= 0 ? "#2e7d32" : "#c04040", whiteSpace: "nowrap" }}>{fmt(fluxoData.saldoFinal)}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* ══ ABA VENDAS ══ */}
      {tab === "vendas" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>

          {/* Filtros */}
          <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", alignItems: "flex-end", marginBottom: "1rem", backgroundColor: "#fff", border: "1px solid rgba(140,100,20,0.1)", borderRadius: "1rem", padding: "1rem 1.25rem" }}>
            <div><label style={{ fontSize: "0.7rem", color: "#9a8060", fontWeight: 700, display: "block", marginBottom: "0.3rem" }}>DE</label><input type="date" value={vendasFrom} onChange={e => setVendasFrom(e.target.value)} style={{ padding: "0.5rem", border: "1px solid rgba(140,100,20,0.2)", borderRadius: "0.5rem", fontFamily: "inherit", width: 150 }} /></div>
            <div><label style={{ fontSize: "0.7rem", color: "#9a8060", fontWeight: 700, display: "block", marginBottom: "0.3rem" }}>ATÉ</label><input type="date" value={vendasTo} onChange={e => setVendasTo(e.target.value)} style={{ padding: "0.5rem", border: "1px solid rgba(140,100,20,0.2)", borderRadius: "0.5rem", fontFamily: "inherit", width: 150 }} /></div>
            <div style={{ display: "flex", gap: "0.5rem" }}>
              {[{ label: "Este mês", fn: () => { setVendasFrom(firstOfMonth()); setVendasTo(lastOfMonth()); } }, { label: "Últimos 30 dias", fn: () => { const d = new Date(); const f = new Date(d.getTime() - 30*24*60*60*1000); setVendasFrom(f.toISOString().split("T")[0]); setVendasTo(d.toISOString().split("T")[0]); } }].map(b => (
                <button key={b.label} onClick={b.fn} style={{ backgroundColor: "#EDE4CC", border: "1px solid rgba(140,100,20,0.2)", color: "#6a4a10", fontWeight: 700, fontSize: "0.78rem", padding: "0.5rem 0.875rem", borderRadius: "0.625rem", cursor: "pointer" }}>{b.label}</button>
              ))}
            </div>
          </div>

          {/* Total vendido */}
          <div style={{ backgroundColor: "#b8891a", borderRadius: "1rem", padding: "1.5rem", color: "#fff" }}>
            <p style={{ fontSize: "0.8rem", opacity: 0.9 }}>TOTAL VENDIDO NO PERÍODO</p>
            <p style={{ fontSize: "2.5rem", fontWeight: 900, marginTop: "0.5rem" }}>{fmt(vendasTotal)}</p>
          </div>

          {/* Vendas por mês */}
          {Object.keys(vendidosPorMes).length > 0 && (
            <div style={{ backgroundColor: "#fff", border: "1px solid rgba(140,100,20,0.1)", borderRadius: "1rem", overflow: "hidden" }}>
              <div style={{ padding: "1.25rem 1.75rem", borderBottom: "1px solid rgba(140,100,20,0.1)" }}>
                <h3 style={{ color: "#1a1510", fontWeight: 700, fontSize: "0.95rem", margin: 0 }}>📊 Vendas por Mês</h3>
              </div>
              <div style={{ padding: "1.25rem 1.75rem", display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                {Object.entries(vendidosPorMes)
                  .sort(([a], [b]) => b.localeCompare(a))
                  .map(([mes, total]) => {
                    const [year, month] = mes.split("-");
                    const monthName = new Date(parseInt(year), parseInt(month) - 1).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
                    return (
                      <div key={mes} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingBottom: "0.75rem", borderBottom: "1px solid rgba(140,100,20,0.05)" }}>
                        <span style={{ color: "#6a4a10", fontWeight: 600, textTransform: "capitalize" }}>{monthName}</span>
                        <span style={{ fontSize: "1.1rem", fontWeight: 700, color: "#b8891a" }}>{fmt(total)}</span>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {/* Vazio */}
          {Object.keys(vendidosPorMes).length === 0 && (
            <div style={{ backgroundColor: "#fff", border: "1px solid rgba(140,100,20,0.1)", borderRadius: "1rem", padding: "2rem", textAlign: "center", color: "#9a8060" }}>
              Nenhuma venda no período selecionado.
            </div>
          )}
        </div>
      )}

      {/* ══ ABA CAIXA ══ */}
      {tab === "caixa" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>

          {/* Patrimônio completo */}
          <div style={{ background: "linear-gradient(135deg, #1a1510, #2a2010)", borderRadius: "1.25rem", padding: "1.75rem 2rem" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "1rem", marginBottom: "1.5rem" }}>
              <div>
                <p style={{ color: "rgba(255,255,255,0.5)", fontSize: "0.72rem", fontWeight: 700, letterSpacing: "0.1em", marginBottom: "0.3rem" }}>PATRIMÔNIO TOTAL DA EMPRESA</p>
                <p style={{ color: (caixaData?.patrimonio || 0) >= 0 ? "#b8891a" : "#c04040", fontSize: "2.5rem", fontWeight: 900, lineHeight: 1 }}>
                  {fmt(caixaData?.patrimonio || 0)}
                </p>
                <div style={{ marginTop: "0.5rem" }}>
                  {editandoCorte ? (
                    <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                      <input type="date" value={corte} onChange={e => setCorte(e.target.value)}
                        style={{ backgroundColor: "rgba(255,255,255,0.1)", border: "1px solid rgba(255,255,255,0.2)", borderRadius: "0.4rem", color: "#fff", padding: "0.2rem 0.5rem", fontSize: "0.75rem" }} />
                      <button onClick={() => { localStorage.setItem("caixa_corte", corte); setEditandoCorte(false); loadCaixa(); }}
                        style={{ backgroundColor: "#b8891a", border: "none", borderRadius: "0.4rem", color: "#fff", padding: "0.2rem 0.625rem", fontSize: "0.72rem", fontWeight: 700, cursor: "pointer" }}>Aplicar</button>
                      <button onClick={() => setEditandoCorte(false)} style={{ background: "none", border: "none", color: "rgba(255,255,255,0.5)", fontSize: "0.72rem", cursor: "pointer" }}>✕</button>
                    </div>
                  ) : (
                    <button onClick={() => setEditandoCorte(true)}
                      style={{ background: "none", border: "none", color: "rgba(255,255,255,0.4)", fontSize: "0.72rem", cursor: "pointer", textDecoration: "underline" }}>
                      A partir de {new Date(corte + "T00:00:00").toLocaleDateString("pt-BR")} · alterar
                    </button>
                  )}
                </div>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                <button onClick={() => setShowAporteForm(showAporteForm === "aporte" ? null : "aporte")}
                  style={{ backgroundColor: "#b8891a", color: "#fff", border: "none", borderRadius: "0.75rem", padding: "0.6rem 1.25rem", fontWeight: 800, fontSize: "0.85rem", cursor: "pointer" }}>
                  💉 Injetar valor
                </button>
                <button onClick={() => setShowAporteForm(showAporteForm === "retirada" ? null : "retirada")}
                  style={{ backgroundColor: "rgba(192,64,64,0.15)", color: "#ffa0a0", border: "1px solid rgba(192,64,64,0.3)", borderRadius: "0.75rem", padding: "0.6rem 1.25rem", fontWeight: 800, fontSize: "0.85rem", cursor: "pointer" }}>
                  💸 Retirada
                </button>
              </div>
            </div>

            {/* Status de Saúde Financeira */}
            {(() => {
              const caixa = caixaData?.caixa || 0;
              const despesasDia = (caixaData?.despesas || 0) / 30;
              const diasCaixa = despesasDia > 0 ? Math.floor(caixa / despesasDia) : 999;
              const saudeColor = caixa < 0 ? "#ff6b6b" : diasCaixa < 30 ? "#ffa500" : "#4aff7a";
              const saudeStatus = caixa < 0 ? "🔴 CRÍTICO" : diasCaixa < 30 ? "🟠 ALERTA" : "🟢 OK";

              return (
                <div style={{ backgroundColor: "rgba(255,255,255,0.1)", borderRadius: "0.875rem", padding: "1rem", marginBottom: "1rem", borderLeft: `4px solid ${saudeColor}` }}>
                  <p style={{ fontSize: "0.72rem", fontWeight: 700, color: "rgba(255,255,255,0.7)", marginBottom: "0.3rem" }}>SAÚDE FINANCEIRA</p>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <p style={{ fontSize: "1.5rem", fontWeight: 900, color: saudeColor }}>{saudeStatus}</p>
                    {diasCaixa !== 999 && <p style={{ fontSize: "0.9rem", color: "rgba(255,255,255,0.8)" }}>⏱️ {diasCaixa} dias de caixa</p>}
                  </div>
                  {caixa < 0 && <p style={{ fontSize: "0.68rem", color: "#ff9999", marginTop: "0.5rem", fontWeight: 700 }}>⚠️ Caixa negativo! Você deve {fmt(Math.abs(caixa))}</p>}
                </div>
              );
            })()}

            {/* Decomposição do patrimônio */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "0.75rem" }}>
              {[
                {
                  emoji: "💵", label: "Caixa disponível",
                  value: caixaData?.caixa || 0,
                  sub: "Receitas + aportes − todas as despesas",
                  color: (caixaData?.caixa || 0) >= 0 ? "#4aff7a" : "#ff6b6b",
                },
                {
                  emoji: "📦", label: "Estoque (ao custo)",
                  value: caixaData?.estoqueValor || 0,
                  sub: "Dinheiro convertido em mercadoria",
                  color: "#ffd166",
                },
                {
                  emoji: "📒", label: "A receber",
                  value: caixaData?.aReceber || 0,
                  sub: "Caderno em aberto",
                  color: "#74b9ff",
                },
              ].map(k => (
                <div key={k.label} style={{ backgroundColor: "rgba(255,255,255,0.06)", borderRadius: "0.875rem", padding: "1rem" }}>
                  <p style={{ fontSize: "1.2rem", marginBottom: "0.25rem" }}>{k.emoji}</p>
                  <p style={{ fontSize: "1.25rem", fontWeight: 900, color: k.color }}>{fmt(k.value)}</p>
                  <p style={{ fontSize: "0.72rem", fontWeight: 700, color: "rgba(255,255,255,0.6)", marginTop: "0.2rem" }}>{k.label}</p>
                  <p style={{ fontSize: "0.62rem", color: "rgba(255,255,255,0.35)", marginTop: "0.1rem" }}>{k.sub}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Formulário de aporte / retirada */}
          {showAporteForm && (
            <div style={{ backgroundColor: "#fff", border: `2px solid ${showAporteForm === "retirada" ? "rgba(192,64,64,0.3)" : "rgba(184,137,26,0.3)"}`, borderRadius: "1rem", padding: "1.25rem" }}>
              <p style={{ fontWeight: 800, color: "#1a1510", marginBottom: "1rem" }}>
                {showAporteForm === "retirada" ? "💸 Retirada de capital" : "💉 Injeção de capital"}
              </p>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 2fr", gap: "0.75rem", marginBottom: "0.875rem" }}>
                <div>
                  <label style={{ fontSize: "0.75rem", fontWeight: 700, color: "#9a8060", display: "block", marginBottom: "0.3rem" }}>Valor (R$) *</label>
                  <input type="number" style={inp()} placeholder="0,00" value={aporteForm.amount} onChange={e => setAporteForm(f => ({ ...f, amount: e.target.value }))} />
                </div>
                <div>
                  <label style={{ fontSize: "0.75rem", fontWeight: 700, color: "#9a8060", display: "block", marginBottom: "0.3rem" }}>Data *</label>
                  <input type="date" style={inp()} value={aporteForm.date} onChange={e => setAporteForm(f => ({ ...f, date: e.target.value }))} />
                </div>
                <div>
                  <label style={{ fontSize: "0.75rem", fontWeight: 700, color: "#9a8060", display: "block", marginBottom: "0.3rem" }}>Descrição</label>
                  <input style={inp()} placeholder="Ex: Aporte para compra de estoque" value={aporteForm.description} onChange={e => setAporteForm(f => ({ ...f, description: e.target.value }))} />
                </div>
              </div>
              <div style={{ display: "flex", gap: "0.5rem" }}>
                <button onClick={saveAporte} disabled={savingAporte}
                  style={{ backgroundColor: "#b8891a", color: "#fff", border: "none", borderRadius: "0.625rem", padding: "0.6rem 1.5rem", fontWeight: 700, cursor: "pointer" }}>
                  {savingAporte ? "Salvando..." : "Confirmar aporte"}
                </button>
                <button onClick={() => setShowAporteForm(null)}
                  style={{ backgroundColor: "#FAF6EE", border: "1px solid rgba(140,100,20,0.2)", color: "#9a8060", borderRadius: "0.625rem", padding: "0.6rem 1rem", fontWeight: 700, cursor: "pointer" }}>
                  Cancelar
                </button>
              </div>
            </div>
          )}

          {/* Filtro de período */}
          <div style={{ backgroundColor: "#fff", border: "1px solid rgba(140,100,20,0.1)", borderRadius: "1rem", padding: "1rem 1.25rem", display: "flex", gap: "0.75rem", flexWrap: "wrap", alignItems: "flex-end" }}>
            <div>
              <label style={{ fontSize: "0.7rem", fontWeight: 700, color: "#9a8060", display: "block", marginBottom: "0.3rem" }}>DE</label>
              <input type="date" value={caixaFrom} onChange={e => setCaixaFrom(e.target.value)} style={inp({ width: 160 })} />
            </div>
            <div>
              <label style={{ fontSize: "0.7rem", fontWeight: 700, color: "#9a8060", display: "block", marginBottom: "0.3rem" }}>ATÉ</label>
              <input type="date" value={caixaTo} onChange={e => setCaixaTo(e.target.value)} style={inp({ width: 160 })} />
            </div>
            <div style={{ display: "flex", gap: "0.4rem" }}>
              {[
                { label: "Este mês", fn: () => { setCaixaFrom(firstOfMonth()); setCaixaTo(lastOfMonth()); } },
                { label: "Hoje", fn: () => { setCaixaFrom(today()); setCaixaTo(today()); } },
                { label: "7 dias", fn: () => { const d = new Date(); d.setDate(d.getDate()-6); setCaixaFrom(d.toISOString().split("T")[0]); setCaixaTo(today()); } },
              ].map(b => (
                <button key={b.label} onClick={b.fn} style={{ backgroundColor: "#FAF6EE", border: "1px solid rgba(140,100,20,0.2)", color: "#7a6030", fontWeight: 700, fontSize: "0.78rem", padding: "0.5rem 0.875rem", borderRadius: "0.5rem", cursor: "pointer" }}>{b.label}</button>
              ))}
            </div>
          </div>

          {/* KPIs do período */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))", gap: "1rem" }}>
            {[
              { emoji: "📥", label: "Receitas recebidas", value: fmt(caixaReceitas), color: "#1a8a2a", bg: "#e8f8e8" },
              { emoji: "💉", label: "Aportes de capital", value: fmt(caixaAportesTotal), color: "#1a6a9a", bg: "#e8f4fd" },
              { emoji: "📤", label: "Despesas", value: fmt(caixaDespesas), color: "#c04040", bg: "#fee8e8" },
              { emoji: "⚖️", label: "Saldo do período", value: fmt(saldoPeriodo), color: saldoPeriodo >= 0 ? "#1a8a2a" : "#c04040", bg: saldoPeriodo >= 0 ? "#e8f8e8" : "#fee8e8" },
            ].map(k => (
              <div key={k.label} style={{ backgroundColor: k.bg, borderRadius: "1rem", padding: "1rem 1.25rem" }}>
                <div style={{ fontSize: "1.2rem", marginBottom: "0.25rem" }}>{k.emoji}</div>
                <div style={{ fontSize: "1.25rem", fontWeight: 900, color: k.color }}>{k.value}</div>
                <div style={{ fontSize: "0.72rem", color: "#9a8060", marginTop: "0.15rem", fontWeight: 700 }}>{k.label}</div>
              </div>
            ))}
          </div>

          {/* Breakdown de despesas por categoria */}
          {caixaDespesas > 0 && (
            <div style={{ backgroundColor: "#fff", border: "1px solid rgba(140,100,20,0.1)", borderRadius: "1rem", overflow: "hidden" }}>
              <div style={{ padding: "1.25rem 1.75rem", borderBottom: "1px solid rgba(140,100,20,0.1)" }}>
                <h3 style={{ color: "#1a1510", fontWeight: 700, fontSize: "0.95rem", margin: 0 }}>💸 Despesas por Categoria</h3>
              </div>
              <div style={{ padding: "1.25rem 1.75rem", display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                {(() => {
                  const categoryMap: { [key: string]: { label: string; emoji: string; total: number } } = {
                    estoque: { label: "Reposição de Estoque", emoji: "🛍️", total: caixaData?.despesasEstoque || 0 },
                    marketing: { label: "Marketing", emoji: "📣", total: 0 },
                    embalagem: { label: "Embalagem", emoji: "📦", total: 0 },
                    frete: { label: "Frete", emoji: "🚚", total: 0 },
                    cartao: { label: "Cartão / Taxa", emoji: "💳", total: 0 },
                    outros: { label: "Outros", emoji: "📋", total: 0 },
                  };

                  const estoqueTotal = caixaData?.despesasEstoque || 0;
                  const outrasTotal = caixaDespesas - estoqueTotal;

                  return [
                    { ...categoryMap.estoque, total: estoqueTotal, percentual: ((estoqueTotal / caixaDespesas) * 100).toFixed(1) },
                    { label: "Outras despesas", emoji: "💼", total: outrasTotal, percentual: ((outrasTotal / caixaDespesas) * 100).toFixed(1) },
                  ].map(cat => (
                    <div key={cat.label} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingBottom: "0.75rem", borderBottom: "1px solid rgba(140,100,20,0.05)" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                        <span style={{ fontSize: "1.2rem" }}>{cat.emoji}</span>
                        <span style={{ color: "#6a4a10", fontWeight: 600 }}>{cat.label}</span>
                      </div>
                      <div style={{ display: "flex", gap: "1rem", alignItems: "center" }}>
                        <span style={{ fontSize: "0.9rem", fontWeight: 700, color: "#b8891a" }}>{cat.percentual}%</span>
                        <span style={{ fontSize: "1rem", fontWeight: 700, color: "#c04040" }}>{fmt(cat.total)}</span>
                      </div>
                    </div>
                  ));
                })()}
              </div>
            </div>
          )}

          {/* Comparação Mês a Mês */}
          {Object.keys(dadosMensais).length > 0 && (
            <div style={{ backgroundColor: "#fff", border: "1px solid rgba(140,100,20,0.1)", borderRadius: "1rem", overflow: "hidden" }}>
              <div style={{ padding: "1.25rem 1.75rem", borderBottom: "1px solid rgba(140,100,20,0.1)" }}>
                <h3 style={{ color: "#1a1510", fontWeight: 700, fontSize: "0.95rem", margin: 0 }}>📊 Receitas vs Despesas (Últimos 6 meses)</h3>
              </div>
              <div style={{ padding: "1.25rem 1.75rem", display: "flex", flexDirection: "column", gap: "1.25rem" }}>
                {Object.entries(dadosMensais).map(([mes, dados]) => {
                  const [year, month] = mes.split("-");
                  const monthName = new Date(parseInt(year), parseInt(month) - 1).toLocaleDateString("pt-BR", { month: "short" }).toUpperCase();
                  const saldo = dados.receitas - dados.despesas;
                  const receitaPct = dados.despesas > 0 ? Math.min(100, (dados.receitas / dados.despesas) * 100) : 100;

                  return (
                    <div key={mes}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.5rem" }}>
                        <span style={{ fontWeight: 700, color: "#1a1510", fontSize: "0.9rem" }}>{monthName} {year}</span>
                        <span style={{ fontSize: "0.85rem", fontWeight: 700, color: saldo >= 0 ? "#2e7d32" : "#c04040" }}>
                          {saldo >= 0 ? "+" : ""}{fmt(saldo)}
                        </span>
                      </div>
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem", marginBottom: "0.75rem" }}>
                        <div>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.3rem" }}>
                            <span style={{ fontSize: "0.75rem", color: "#9a8060", fontWeight: 700 }}>Receitas</span>
                            <span style={{ fontSize: "0.8rem", fontWeight: 700, color: "#2e7d32" }}>{fmt(dados.receitas)}</span>
                          </div>
                          <div style={{ backgroundColor: "#e8f5e9", borderRadius: "0.25rem", height: "6px", overflow: "hidden" }}>
                            <div style={{ backgroundColor: "#4aff7a", height: "100%", width: `${receitaPct}%`, transition: "width 0.3s" }} />
                          </div>
                        </div>
                        <div>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.3rem" }}>
                            <span style={{ fontSize: "0.75rem", color: "#9a8060", fontWeight: 700 }}>Despesas</span>
                            <span style={{ fontSize: "0.8rem", fontWeight: 700, color: "#c04040" }}>{fmt(dados.despesas)}</span>
                          </div>
                          <div style={{ backgroundColor: "#fee8e8", borderRadius: "0.25rem", height: "6px", overflow: "hidden" }}>
                            <div style={{ backgroundColor: "#ff6b6b", height: "100%", width: "100%" }} />
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Histórico de aportes */}
          {caixaAportes.length > 0 && (
            <div style={{ backgroundColor: "#fff", border: "1px solid rgba(140,100,20,0.1)", borderRadius: "1rem", overflow: "hidden" }}>
              <div style={{ backgroundColor: "#FAF6EE", padding: "0.875rem 1.25rem" }}>
                <h3 style={{ fontWeight: 800, fontSize: "0.9rem", color: "#1a1510" }}>💰 Movimentações de capital no período</h3>
              </div>
              {caixaAportes.map(a => {
                const isRetirada = a.amount < 0;
                return (
                  <div key={a.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0.75rem 1.25rem", borderBottom: "1px solid rgba(140,100,20,0.05)" }}>
                    <div>
                      <p style={{ fontWeight: 600, color: "#1a1510", fontSize: "0.875rem" }}>
                        {isRetirada ? "💸 " : "💉 "}
                        {a.description || (isRetirada ? "Retirada de capital" : "Aporte de capital")}
                      </p>
                      <p style={{ fontSize: "0.72rem", color: "#9a8060" }}>{new Date(a.date).toLocaleDateString("pt-BR")}</p>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                      <span style={{ fontWeight: 700, color: isRetirada ? "#c04040" : "#1a6a9a" }}>
                        {isRetirada ? "-" : "+"}{fmt(Math.abs(a.amount))}
                      </span>
                      <button onClick={() => deleteAporte(a.id)} style={{ backgroundColor: "#fee8e8", border: "none", borderRadius: "0.4rem", padding: "0.3rem 0.5rem", color: "#c04040", cursor: "pointer", fontSize: "0.75rem" }}>🗑️</button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ══ ABA LANÇAMENTOS ══ */}
      {tab === "lancamentos" && (
        <div>
          {/* Filtros */}
          <div style={{ backgroundColor: "#fff", border: "1px solid rgba(140,100,20,0.1)", borderRadius: "1rem", padding: "1rem 1.25rem", marginBottom: "1.25rem", display: "flex", gap: "0.75rem", flexWrap: "wrap", alignItems: "flex-end" }}>
            <div><label style={{ fontSize: "0.7rem", color: "#9a8060", fontWeight: 700, display: "block", marginBottom: "0.3rem" }}>DE</label><input type="date" value={from} onChange={e => setFrom(e.target.value)} style={inp({ width: 160 })} /></div>
            <div><label style={{ fontSize: "0.7rem", color: "#9a8060", fontWeight: 700, display: "block", marginBottom: "0.3rem" }}>ATÉ</label><input type="date" value={to} onChange={e => setTo(e.target.value)} style={inp({ width: 160 })} /></div>
            <div><label style={{ fontSize: "0.7rem", color: "#9a8060", fontWeight: 700, display: "block", marginBottom: "0.3rem" }}>FORNECEDOR</label><select value={filterSupplier} onChange={e => setFilterSupplier(e.target.value)} style={inp({ width: 180 })}><option value="">Todos</option>{suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
            <div><label style={{ fontSize: "0.7rem", color: "#9a8060", fontWeight: 700, display: "block", marginBottom: "0.3rem" }}>CATEGORIA</label><select value={filterCategory} onChange={e => setFilterCategory(e.target.value)} style={inp({ width: 200 })}><option value="">Todas</option>{CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}</select></div>
            <button onClick={loadExpenses} style={{ backgroundColor: "#b8891a", color: "#fff", fontWeight: 700, fontSize: "0.8rem", padding: "0.6rem 1.25rem", borderRadius: "0.625rem", border: "none", cursor: "pointer", height: 37 }}>Filtrar</button>
            <button onClick={() => { setFrom(firstOfMonth()); setTo(today()); setFilterSupplier(""); setFilterCategory(""); }} style={{ backgroundColor: "#fff", border: "1px solid rgba(140,100,20,0.2)", color: "#9a8060", fontWeight: 700, fontSize: "0.8rem", padding: "0.6rem 1rem", borderRadius: "0.625rem", cursor: "pointer", height: 37 }}>Limpar</button>
          </div>

          {/* KPI + gráfico categorias */}
          <div style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: "1rem", marginBottom: "1.5rem" }}>
            <div style={{ backgroundColor: "#b8891a", borderRadius: "1rem", padding: "1.5rem 2rem", display: "flex", flexDirection: "column", justifyContent: "center", minWidth: 200 }}>
              <div style={{ color: "rgba(255,255,255,0.75)", fontSize: "0.75rem", fontWeight: 700, marginBottom: "0.5rem" }}>TOTAL NO PERÍODO</div>
              <div style={{ color: "#fff", fontSize: "2rem", fontWeight: 900, lineHeight: 1 }}>{fmt(total)}</div>
              <div style={{ color: "rgba(255,255,255,0.6)", fontSize: "0.7rem", marginTop: "0.4rem" }}>{expenses.length} lançamentos</div>
            </div>
            {byCategory.length > 0 ? (
              <div style={{ backgroundColor: "#fff", border: "1px solid rgba(140,100,20,0.1)", borderRadius: "1rem", padding: "1.25rem" }}>
                <h3 style={{ color: "#1a1510", fontWeight: 800, fontSize: "0.875rem", marginBottom: "1rem" }}>Por categoria</h3>
                <div style={{ display: "flex", flexDirection: "column", gap: "0.625rem" }}>
                  {byCategory.map(c => (
                    <div key={c.value}>
                      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "0.25rem" }}>
                        <span style={{ fontSize: "0.75rem", color: "#5a4a2a" }}>{c.label}</span>
                        <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "#1a1510" }}>{fmt(c.total)}</span>
                      </div>
                      <div style={{ height: 8, backgroundColor: "#f0e8d0", borderRadius: 999 }}>
                        <div style={{ height: "100%", width: `${Math.round((c.total/maxCat)*100)}%`, backgroundColor: "#b8891a", borderRadius: 999 }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div style={{ backgroundColor: "#fff", border: "1px solid rgba(140,100,20,0.1)", borderRadius: "1rem", padding: "2rem", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <p style={{ color: "#b8a080", fontSize: "0.875rem" }}>Nenhuma despesa no período.</p>
              </div>
            )}
          </div>

          {/* Tabela */}
          <div style={{ backgroundColor: "#fff", border: "1px solid rgba(140,100,20,0.1)", borderRadius: "1rem", overflow: "hidden" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "1rem 1.25rem", borderBottom: "1px solid rgba(140,100,20,0.08)", backgroundColor: "#FAF6EE" }}>
              <h2 style={{ color: "#1a1510", fontWeight: 800, fontSize: "1rem" }}>Lançamentos</h2>
              <span style={{ fontSize: "0.75rem", color: "#9a8060" }}>{expenses.length} registros</span>
            </div>
            {loading ? <div style={{ textAlign: "center", padding: "3rem", color: "#b8a080" }}>Carregando...</div>
            : expenses.length === 0 ? <div style={{ textAlign: "center", padding: "3rem" }}><p style={{ color: "#b8a080", marginBottom: "1rem" }}>Nenhuma despesa encontrada.</p><button onClick={openNew} style={{ backgroundColor: "#b8891a", color: "#fff", fontWeight: 700, padding: "0.6rem 1.25rem", borderRadius: "0.75rem", border: "none", cursor: "pointer" }}>+ Lançar primeira despesa</button></div>
            : (
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.875rem" }}>
                  <thead><tr style={{ backgroundColor: "#FDFAF4" }}>{["Data","Descrição","Categoria","Fornecedor","Pagamento","Valor",""].map(h => <th key={h} style={{ textAlign: "left", padding: "0.75rem 1rem", color: "#9a8060", fontWeight: 700, fontSize: "0.75rem", borderBottom: "1px solid rgba(140,100,20,0.08)", whiteSpace: "nowrap" }}>{h}</th>)}</tr></thead>
                  <tbody>
                    {expenses.map(e => (
                      <tr key={e.id} style={{ borderBottom: "1px solid rgba(140,100,20,0.05)" }}>
                        <td style={{ padding: "0.75rem 1rem", color: "#9a8060", fontSize: "0.8rem", whiteSpace: "nowrap" }}>{new Date(e.date).toLocaleDateString("pt-BR")}</td>
                        <td style={{ padding: "0.75rem 1rem", color: "#1a1510", fontWeight: 600 }}>{e.description}{e.notes && <div style={{ color: "#9a8060", fontSize: "0.7rem", fontWeight: 400 }}>{e.notes}</div>}</td>
                        <td style={{ padding: "0.75rem 1rem" }}><span style={{ fontSize: "0.7rem", backgroundColor: "#f0e8d0", color: "#7a5a10", padding: "0.2rem 0.5rem", borderRadius: 999, whiteSpace: "nowrap" }}>{catLabel(e.category)}</span></td>
                        <td style={{ padding: "0.75rem 1rem", color: "#5a4a2a", fontSize: "0.8rem" }}>{e.supplier?.name || "—"}</td>
                        <td style={{ padding: "0.75rem 1rem", color: "#5a4a2a", fontSize: "0.8rem" }}>{payLabel(e.paymentMethod)}</td>
                        <td style={{ padding: "0.75rem 1rem", color: "#c04040", fontWeight: 700, whiteSpace: "nowrap" }}>-{fmt(e.amount)}</td>
                        <td style={{ padding: "0.75rem 1rem" }}><div style={{ display: "flex", gap: "0.4rem" }}><button onClick={() => openEdit(e)} style={{ backgroundColor: "#FAF6EE", border: "1px solid rgba(140,100,20,0.2)", color: "#b8891a", fontWeight: 700, fontSize: "0.7rem", padding: "0.3rem 0.625rem", borderRadius: "0.5rem", cursor: "pointer" }}>Editar</button><button onClick={() => handleDelete(e.id)} style={{ backgroundColor: "#fee8e8", border: "1px solid rgba(192,64,64,0.2)", color: "#c04040", fontWeight: 700, fontSize: "0.7rem", padding: "0.3rem 0.625rem", borderRadius: "0.5rem", cursor: "pointer" }}>Excluir</button></div></td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot><tr style={{ backgroundColor: "#FAF6EE" }}><td colSpan={5} style={{ padding: "0.875rem 1rem", fontWeight: 700, color: "#1a1510" }}>Total</td><td style={{ padding: "0.875rem 1rem", fontWeight: 900, color: "#c04040", fontSize: "1rem" }}>-{fmt(total)}</td><td /></tr></tfoot>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ══ ABA CARTÃO ══ */}
      {tab === "cartao" && (
        <div>
          <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", alignItems: "flex-end", marginBottom: "1.5rem", backgroundColor: "#fff", border: "1px solid rgba(140,100,20,0.1)", borderRadius: "1rem", padding: "1rem 1.25rem" }}>
            <div><label style={{ fontSize: "0.7rem", color: "#9a8060", fontWeight: 700, display: "block", marginBottom: "0.3rem" }}>MÊS DA FATURA</label><input type="month" value={cardMonth} onChange={e => setCardMonth(e.target.value)} style={inp({ width: 180 })} /></div>
            <div>
              <label style={{ fontSize: "0.7rem", color: "#9a8060", fontWeight: 700, display: "block", marginBottom: "0.3rem" }}>Fornecedor</label>
              <select value={cardSupplier} onChange={e => setCardSupplier(e.target.value)} data-filtro="fornecedor-a-pagar"
                style={{ padding: "0.5rem 0.7rem", borderRadius: "0.5rem", border: "1px solid rgba(140,100,20,0.25)", fontSize: "0.85rem" }}>
                <option value="">Todos</option>
                {suppliers.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
              </select>
            </div>
            <div style={{ display: "flex", gap: "0.5rem" }}>
              {[{ label: "Mês atual", fn: () => setCardMonth(`${nowDate.getFullYear()}-${String(nowDate.getMonth()+1).padStart(2,"0")}`) }, { label: "Próximo mês", fn: () => setCardMonth(`${nextM.getFullYear()}-${String(nextM.getMonth()+1).padStart(2,"0")}`) }].map(b => (
                <button key={b.label} onClick={b.fn} style={{ backgroundColor: "#f0e8ff", border: "1px solid rgba(106,48,184,0.2)", color: "#6a30b8", fontWeight: 700, fontSize: "0.78rem", padding: "0.5rem 0.875rem", borderRadius: "0.625rem", cursor: "pointer" }}>{b.label}</button>
              ))}
            </div>
          </div>
          <div style={{ backgroundColor: "#6a30b8", borderRadius: "1rem", padding: "1.25rem 1.75rem", marginBottom: "1.25rem", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <p style={{ color: "rgba(255,255,255,0.7)", fontSize: "0.75rem", fontWeight: 700 }}>FALTA PAGAR — {MESES[parseInt(cardMonth.split("-")[1])-1]}/{cardMonth.split("-")[0]}</p>
              <p data-resumo="falta-pagar" style={{ color: "#fff", fontSize: "1.75rem", fontWeight: 900 }}>{fmt(cardEmAberto)}</p>
              <p style={{ color: "rgba(255,255,255,0.65)", fontSize: "0.78rem", marginTop: "0.2rem" }}>
                {cardPago > 0 ? `${fmt(cardPago)} já pago · ` : ""}{fmt(cardTotal)} no mês
              </p>
            </div>
            <p style={{ color: "rgba(255,255,255,0.6)", fontSize: "0.8rem" }}>{cardExpenses.length} lançamentos</p>
          </div>
          <CardPaymentForm onSuccess={loadCardExpenses} />
          {/* ── quitar de uma vez o que ficou para trás ── */}
          {previa && previa.quantas > 0 && (
            <div data-bloco="quitar-antigas" style={{ backgroundColor: "#fff8e1", border: "1px solid rgba(184,137,26,0.45)", borderRadius: "0.875rem", padding: "1rem 1.1rem", marginBottom: "1rem" }}>
              <div style={{ color: "#5a4a2a", fontSize: "0.85rem", lineHeight: 1.6, marginBottom: "0.7rem" }}>
                <strong data-valor="previa-quantas">{previa.quantas}</strong> conta(s) com vencimento até a data abaixo
                ainda estão sem a marca de pagas, somando <strong>{fmt(previa.total)}</strong>.
                <br />
                <span style={{ color: "#9a8060", fontSize: "0.78rem" }}>
                  Isto só marca o que já foi pago. Nenhum valor é alterado nem apagado, e dá para desmarcar uma a uma depois.
                </span>
              </div>
              <div style={{ display: "flex", gap: "0.6rem", alignItems: "center", flexWrap: "wrap" }}>
                <input type="date" data-campo="quitar-ate" value={quitarAte}
                  onChange={e => { setQuitarAte(e.target.value); setRecadoQuitar(""); }} onBlur={verPrevia}
                  style={{ ...inp({ width: "auto" }) }} />
                <button onClick={confirmarQuitacao} disabled={quitando} data-acao="quitar-antigas"
                  style={{ backgroundColor: "#1f7a3a", color: "#fff", fontWeight: 800, fontSize: "0.82rem", padding: "0.6rem 1.1rem", borderRadius: "0.7rem", border: "none", cursor: quitando ? "wait" : "pointer", whiteSpace: "nowrap" }}>
                  {quitando ? "marcando…" : `✓ Marcar as ${previa.quantas} como pagas`}
                </button>
              </div>
              {recadoQuitar && <p data-recado="quitar" style={{ color: "#1f7a3a", fontSize: "0.8rem", fontWeight: 700, marginTop: "0.6rem" }}>{recadoQuitar}</p>}
            </div>
          )}
          {recadoQuitar && (!previa || previa.quantas === 0) && (
            <p data-recado="quitar" style={{ color: "#1f7a3a", fontSize: "0.82rem", fontWeight: 700, marginBottom: "0.8rem" }}>{recadoQuitar}</p>
          )}

          <p style={{ color: "#9a8060", fontSize: "0.78rem", margin: "0 0 0.5rem 0.25rem" }}>
            Clique numa linha para ajustar o vencimento ou o valor daquela parcela. As outras parcelas da mesma compra não mudam.
          </p>
          <div style={{ backgroundColor: "#fff", border: "1px solid rgba(140,100,20,0.1)", borderRadius: "1rem", overflow: "hidden" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.875rem" }}>
              <thead><tr style={{ backgroundColor: "#f0e8ff" }}>{["Compra","Vencimento","Fornecedor","Descrição","Parcela","Valor","Pago"].map(h => <th key={h} style={{ textAlign: "left", padding: "0.75rem 1rem", color: "#6a30b8", fontWeight: 700, fontSize: "0.75rem", borderBottom: "1px solid rgba(106,48,184,0.1)" }}>{h}</th>)}</tr></thead>
              <tbody>
                {cardExpenses.length === 0 ? <tr><td colSpan={7} style={{ textAlign: "center", padding: "2rem", color: "#b8a080" }}>Nenhuma despesa no cartão neste período.</td></tr>
                : cardExpenses.map(e => {
                  const paga = !!e.paidAt;
                  const isOverdue = !paga && e.dueDate && new Date(e.dueDate) < new Date();
                  const parcelas = e.installments && e.installments > 1 ? e.installments : 1;
                  return (
                    <tr key={e.id} data-linha-parcela={e.id} onClick={() => abrirParcela(e)} title="Clique para ajustar esta parcela" style={{ borderBottom: "1px solid rgba(106,48,184,0.06)", backgroundColor: paga ? "#f1f8f2" : isOverdue ? "#fff0f0" : "transparent", cursor: "pointer", opacity: paga ? 0.75 : 1 }}>
                      <td style={{ padding: "0.75rem 1rem", color: "#9a8060", fontSize: "0.8rem" }}>{new Date(e.date).toLocaleDateString("pt-BR")}</td>
                      <td style={{ padding: "0.75rem 1rem", fontWeight: 700, color: isOverdue ? "#c04040" : "#6a30b8", fontSize: "0.8rem", whiteSpace: "nowrap" }}>{e.dueDate ? new Date(e.dueDate).toLocaleDateString("pt-BR") : "—"}{isOverdue && " ⚠️"}</td>
                      <td data-celula="fornecedor" style={{ padding: "0.75rem 1rem", color: e.supplier ? "#1a1510" : "#b8a080", fontWeight: 700, fontSize: "0.8rem", whiteSpace: "nowrap" }}>{e.supplier?.name || "—"}</td>
                      <td style={{ padding: "0.75rem 1rem", color: "#1a1510", fontWeight: 600 }}>{e.description}</td>
                      <td style={{ padding: "0.75rem 1rem", color: "#6a30b8", fontSize: "0.78rem" }}>{parcelas > 1 ? `${e.installmentNumber || 1}/${parcelas}` : "À vista"}</td>
                      <td style={{ padding: "0.75rem 1rem", color: paga ? "#9a8060" : "#c04040", fontWeight: 700, textDecoration: paga ? "line-through" : "none" }}>-{fmt(e.amount)}</td>
                      <td style={{ padding: "0.75rem 1rem" }}>
                        <button
                          data-acao="marcar-paga" data-paga={paga ? "sim" : "nao"} data-parcela={e.id}
                          title={paga ? "Paga — clique para desmarcar" : "Marcar como paga"}
                          onClick={ev => { ev.stopPropagation(); marcarPaga(e, !paga); }}
                          style={{
                            backgroundColor: paga ? "#1f7a3a" : "transparent",
                            border: paga ? "1px solid #1f7a3a" : "1px solid rgba(140,100,20,0.35)",
                            color: paga ? "#fff" : "#9a8060",
                            fontWeight: 800, fontSize: "0.75rem", padding: "0.35rem 0.7rem",
                            borderRadius: "0.5rem", cursor: "pointer", whiteSpace: "nowrap",
                          }}>
                          {paga ? "✓ paga" : "marcar"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              {cardExpenses.length > 0 && <tfoot><tr style={{ backgroundColor: "#f0e8ff" }}><td colSpan={5} style={{ padding: "0.75rem 1rem", fontWeight: 700, color: "#6a30b8" }}>Total</td><td style={{ padding: "0.75rem 1rem", fontWeight: 900, color: "#6a30b8" }}>-{fmt(cardTotal)}</td><td /></tr></tfoot>}
            </table>
          </div>
        </div>
      )}

      {/* Modal de UMA parcela — aba "a pagar" */}
      {parcelaEdit && (
        <div onClick={() => setParcelaEdit(null)} style={{ position: "fixed", inset: 0, backgroundColor: "rgba(0,0,0,0.4)", zIndex: 1100, display: "flex", alignItems: "center", justifyContent: "center", padding: "1rem" }}>
          <div onClick={ev => ev.stopPropagation()} data-modal="parcela" style={{ backgroundColor: "#FAF6EE", borderRadius: "1.25rem", padding: "1.75rem", width: "100%", maxWidth: 440, boxShadow: "0 20px 60px rgba(0,0,0,0.2)" }}>
            <h2 style={{ color: "#1a1510", fontWeight: 900, fontSize: "1.05rem", marginBottom: "0.25rem" }}>Ajustar esta parcela</h2>
            <p style={{ color: "#9a8060", fontSize: "0.8rem", marginBottom: "1.25rem", lineHeight: 1.5 }}>
              {parcelaEdit.supplier?.name ? <strong>{parcelaEdit.supplier.name} — </strong> : null}
              {parcelaEdit.description}
              {parcelaEdit.installments && parcelaEdit.installments > 1
                ? ` (parcela ${parcelaEdit.installmentNumber || 1} de ${parcelaEdit.installments})` : ""}
            </p>

            {parcelaErro && <div data-erro="parcela" style={{ backgroundColor: "#fee8e8", border: "1px solid rgba(192,64,64,0.3)", borderRadius: "0.625rem", padding: "0.7rem 0.9rem", marginBottom: "1rem", color: "#c04040", fontSize: "0.8rem" }}>{parcelaErro}</div>}

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem", marginBottom: "1.25rem" }}>
              <div>
                <label style={{ fontSize: "0.75rem", fontWeight: 700, color: "#5a4a2a", display: "block", marginBottom: "0.4rem" }}>Vencimento</label>
                <input type="date" data-campo="parcela-vencimento" value={parcelaForm.dueDate}
                  onChange={ev => setParcelaForm(f => ({ ...f, dueDate: ev.target.value }))} style={inp()} />
              </div>
              <div>
                <label style={{ fontSize: "0.75rem", fontWeight: 700, color: "#5a4a2a", display: "block", marginBottom: "0.4rem" }}>Valor (R$)</label>
                <input type="text" data-campo="parcela-valor" value={parcelaForm.amount}
                  onChange={ev => setParcelaForm(f => ({ ...f, amount: ev.target.value }))} style={inp()} />
              </div>
            </div>

            <p style={{ color: "#9a8060", fontSize: "0.75rem", lineHeight: 1.5, marginBottom: "1rem" }}>
              Só esta parcela muda. As outras da mesma compra ficam como estão.
            </p>

            <div style={{ display: "flex", gap: "0.75rem", justifyContent: "flex-end", marginBottom: "0.9rem" }}>
              <button onClick={() => setParcelaEdit(null)} style={{ backgroundColor: "transparent", border: "1px solid rgba(140,100,20,0.3)", color: "#9a8060", fontWeight: 700, fontSize: "0.85rem", padding: "0.6rem 1.1rem", borderRadius: "0.7rem", cursor: "pointer" }}>Cancelar</button>
              <button onClick={salvarParcela} disabled={salvandoParcela} data-acao="salvar-parcela" style={{ backgroundColor: "#b8891a", color: "#fff", fontWeight: 800, fontSize: "0.85rem", padding: "0.6rem 1.4rem", borderRadius: "0.7rem", border: "none", cursor: salvandoParcela ? "wait" : "pointer" }}>{salvandoParcela ? "salvando…" : "Salvar"}</button>
            </div>

            {/*
              FALTOU UMA PARCELA, OU SOBROU. Acontece quando o parcelamento
              lançado não bate com o do fornecedor — a entrada que já conta
              como primeira, por exemplo. Antes a saída era apagar a compra e
              relançar, perdendo o que já estava marcado como pago.
            */}
            <div style={{ borderTop: "1px solid rgba(140,100,20,0.15)", paddingTop: "0.9rem", display: "flex", gap: "0.75rem", flexWrap: "wrap", alignItems: "center" }}>
              <button onClick={adicionarParcela} disabled={salvandoParcela} data-acao="adicionar-parcela"
                style={{ backgroundColor: "#f0e8ff", border: "1px solid rgba(106,48,184,0.3)", color: "#6a30b8", fontWeight: 800, fontSize: "0.8rem", padding: "0.5rem 1rem", borderRadius: "0.6rem", cursor: "pointer" }}>
                + Acrescentar parcela nesta compra
              </button>
              <button onClick={excluirParcela} disabled={salvandoParcela} data-acao="excluir-parcela"
                style={{ backgroundColor: "transparent", border: "1px solid rgba(192,64,64,0.3)", color: "#c04040", fontWeight: 700, fontSize: "0.8rem", padding: "0.5rem 0.9rem", borderRadius: "0.6rem", cursor: "pointer" }}>
                Apagar esta parcela
              </button>
            </div>
            <p style={{ color: "#9a8060", fontSize: "0.72rem", lineHeight: 1.5, marginTop: "0.6rem" }}>
              A parcela nova entra com a data e o valor escritos acima, na mesma compra.
            </p>
          </div>
        </div>
      )}

      {/* Modal despesa */}
      {showForm && (
        <div style={{ position: "fixed", inset: 0, backgroundColor: "rgba(0,0,0,0.4)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: "1rem" }}>
          <div style={{ backgroundColor: "#FAF6EE", borderRadius: "1.25rem", padding: "2rem", width: "100%", maxWidth: 520, boxShadow: "0 20px 60px rgba(0,0,0,0.2)", maxHeight: "90vh", overflowY: "auto" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.5rem" }}>
              <h2 style={{ color: "#1a1510", fontWeight: 900, fontSize: "1.1rem" }}>{editId ? "Editar Despesa" : "Nova Despesa"}</h2>
              <button onClick={() => setShowForm(false)} style={{ background: "none", border: "none", fontSize: "1.25rem", cursor: "pointer", color: "#9a8060" }}>✕</button>
            </div>
            {error && <div style={{ backgroundColor: "#fee8e8", border: "1px solid rgba(192,64,64,0.3)", borderRadius: "0.625rem", padding: "0.75rem 1rem", marginBottom: "1rem", color: "#c04040", fontSize: "0.8rem" }}>{error}</div>}
            <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
                <div><label style={{ fontSize: "0.75rem", fontWeight: 700, color: "#5a4a2a", display: "block", marginBottom: "0.4rem" }}>Data *</label><input type="date" value={form.date} onChange={e => setForm(f => ({ ...f, date: e.target.value }))} style={inp()} /></div>
                <div><label style={{ fontSize: "0.75rem", fontWeight: 700, color: "#5a4a2a", display: "block", marginBottom: "0.4rem" }}>Valor (R$) *</label><input type="text" placeholder="0,00" value={form.amount} onChange={e => setForm(f => ({ ...f, amount: e.target.value }))} style={inp()} /></div>
              </div>
              <div><label style={{ fontSize: "0.75rem", fontWeight: 700, color: "#5a4a2a", display: "block", marginBottom: "0.4rem" }}>Descrição *</label><input type="text" placeholder="Ex: Compra de leggings" value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} style={inp()} /></div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
                <div><label style={{ fontSize: "0.75rem", fontWeight: 700, color: "#5a4a2a", display: "block", marginBottom: "0.4rem" }}>Categoria</label><select value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))} style={inp()}>{CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}</select></div>
                <div><label style={{ fontSize: "0.75rem", fontWeight: 700, color: "#5a4a2a", display: "block", marginBottom: "0.4rem" }}>Pagamento</label><select value={form.paymentMethod} onChange={e => setForm(f => ({ ...f, paymentMethod: e.target.value, installments: "1", dueDate: "", modo: "parcelado" }))} style={inp()}>{PAYMENTS.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}</select></div>
              </div>
              {form.paymentMethod === "quinzenal" && (
                <div style={{ backgroundColor: "#eef6f0", border: "1px solid rgba(31,92,58,0.22)", borderRadius: "0.75rem", padding: "0.9rem 1rem", display: "grid", gap: "0.7rem" }}>
                  <p style={{ fontSize: "0.75rem", fontWeight: 800, color: "#1f5c3a", margin: 0 }}>🗓️ Entrada + parcelas de 14 em 14 dias</p>

                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: "0.7rem" }}>
                    <div>
                      <label style={{ fontSize: "0.75rem", fontWeight: 700, color: "#5a4a2a", display: "block", marginBottom: "0.4rem" }}>Entrada (hoje)</label>
                      <input value={form.entrada} onChange={e => setForm(f => ({ ...f, entrada: e.target.value }))}
                        placeholder="0,00" data-campo="entrada" style={inp()} />
                    </div>
                    <div>
                      <label style={{ fontSize: "0.75rem", fontWeight: 700, color: "#5a4a2a", display: "block", marginBottom: "0.4rem" }}>Parcelas quinzenais</label>
                      <select value={form.installments} onChange={e => setForm(f => ({ ...f, installments: e.target.value }))} data-campo="parcelas-quinzenais" style={inp()}>
                        {[1,2,3,4,5,6,8,10,12].map(n => <option key={n} value={n}>{n}x</option>)}
                      </select>
                    </div>
                    <div>
                      <label style={{ fontSize: "0.75rem", fontWeight: 700, color: "#5a4a2a", display: "block", marginBottom: "0.4rem" }}>Data da 1ª parcela</label>
                      <input type="date" value={form.dueDate} onChange={e => setForm(f => ({ ...f, dueDate: e.target.value }))} data-campo="primeira-parcela" style={inp()} />
                    </div>
                  </div>

                  {/*
                    CADA PARCELA EDITÁVEL, com a grade de 14 dias como palpite.
                    Nas três compras reais as datas batem na grade; o que ainda
                    foge dela é o centavo (1017,22 ÷ 4 = 254,305) e a parcela
                    paga adiantada. Salvar o que está escrito aqui é o que faz
                    o lançamento fechar com o extrato do aplicativo.
                  */}
                  {linhasDaParcela.length > 0 && (
                    <div data-bloco="parcelas" style={{ display: "grid", gap: "0.4rem" }}>
                      {linhasDaParcela.map((l, i) => (
                        <div key={i} style={{ display: "flex", gap: "0.45rem", alignItems: "center" }}>
                          <span style={{ fontSize: "0.75rem", color: "#5a4a2a", fontWeight: 700, minWidth: 28 }}>{i + 1}ª</span>
                          <input type="date" value={l.dueDate} data-parcela-data={i}
                            onChange={e => setLinhasDaParcela(v => v.map((x, j) => j === i ? { ...x, dueDate: e.target.value } : x))}
                            style={{ ...inp(), flex: "1 1 130px" }} />
                          <input value={l.amount} data-parcela-valor={i} placeholder="0,00"
                            onChange={e => setLinhasDaParcela(v => v.map((x, j) => j === i ? { ...x, amount: e.target.value } : x))}
                            style={{ ...inp(), flex: "0 1 110px" }} />
                        </div>
                      ))}
                      {(() => {
                        const soma = linhasDaParcela.reduce((n, l) => n + (parseFloat((l.amount || "0").replace(",", ".")) || 0), 0);
                        const total = parseFloat((form.amount || "0").replace(",", ".")) || 0;
                        const ent = parseFloat((form.entrada || "0").replace(",", ".")) || 0;
                        const dif = Math.round((total - ent - soma) * 100) / 100;
                        if (total <= 0) return null;
                        /*
                          A sobra aparece em vez de ser absorvida calada. Foi
                          exatamente um resto de dois centavos que fez a conta
                          dele não bater com a do fornecedor.
                        */
                        return Math.abs(dif) < 0.005 ? (
                          <p style={{ fontSize: "0.76rem", color: "#1f5c3a", margin: "0.15rem 0 0" }}>
                            ✓ as parcelas somam exatamente o que falta.
                          </p>
                        ) : (
                          <p style={{ fontSize: "0.76rem", color: "#b8891a", margin: "0.15rem 0 0" }}>
                            ⚠️ faltam {fmt(dif)} para fechar com o total — ajusta uma parcela.
                          </p>
                        );
                      })()}
                    </div>
                  )}

                  {/*
                    A CONTA FICA À VISTA ANTES DE SALVAR.
                    Entrada e parcelamento é onde a conta dele não fechava; ver
                    "entrada X + 4 de Y = Z" na tela é o que deixa o erro de
                    digitação aparecer antes de virar seis lançamentos errados.
                  */}
                  {(() => {
                    const total = parseFloat((form.amount || "0").replace(",", ".")) || 0;
                    const ent = parseFloat((form.entrada || "0").replace(",", ".")) || 0;
                    const n = parseInt(form.installments) || 1;
                    if (total <= 0) return null;
                    if (ent > total) return (
                      <p style={{ fontSize: "0.78rem", color: "#c04040", fontWeight: 700, margin: 0 }}>
                        A entrada é maior que o total da compra.
                      </p>
                    );
                    const parcela = (total - ent) / n;
                    return (
                      <p data-resumo="quinzenal" style={{ fontSize: "0.78rem", color: "#1f5c3a", margin: 0, lineHeight: 1.5 }}>
                        {ent > 0 ? `Entrada de ${fmt(ent)} hoje` : "Sem entrada"} + {n}x de {fmt(parcela)} a cada 14 dias — total {fmt(total)}.
                      </p>
                    );
                  })()}
                </div>
              )}

              {form.paymentMethod === "cartao_credito" && (
                <div style={{ backgroundColor: "#f0e8ff", border: "1px solid rgba(106,48,184,0.2)", borderRadius: "0.75rem", padding: "1rem", display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                  <p style={{ fontSize: "0.75rem", fontWeight: 800, color: "#6a30b8" }}>💳 Cartão de crédito</p>

                  {/* Dividir e repetir são contas opostas e viviam no mesmo
                      campo "Parcelas". Uma assinatura mensal de R$ 113,48
                      lançada "em 12x" virava doze cobranças de R$ 9,46. */}
                  <div style={{ display: "flex", gap: "0.5rem" }}>
                    {[
                      { v: "parcelado",  t: "Parcelado",  d: "divide o valor" },
                      { v: "recorrente", t: "Recorrente", d: "repete todo mês" },
                    ].map(op => (
                      <button key={op.v} type="button"
                        onClick={() => setForm(f => ({ ...f, modo: op.v }))}
                        style={{
                          flex: 1, textAlign: "left", cursor: "pointer",
                          padding: "0.55rem 0.7rem", borderRadius: "0.5rem",
                          border: `2px solid ${form.modo === op.v ? "#6a30b8" : "rgba(106,48,184,0.25)"}`,
                          backgroundColor: form.modo === op.v ? "#6a30b8" : "#fff",
                          color: form.modo === op.v ? "#fff" : "#6a30b8",
                        }}>
                        <span style={{ display: "block", fontSize: "0.78rem", fontWeight: 800 }}>{op.t}</span>
                        <span style={{ display: "block", fontSize: "0.68rem", opacity: 0.85 }}>{op.d}</span>
                      </button>
                    ))}
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
                    <div>
                      <label style={{ fontSize: "0.75rem", fontWeight: 700, color: "#5a4a2a", display: "block", marginBottom: "0.4rem" }}>
                        {form.modo === "recorrente" ? "Repetir por" : "Parcelas"}
                      </label>
                      <select value={form.installments} onChange={e => setForm(f => ({ ...f, installments: e.target.value }))} style={inp()}>
                        {[1,2,3,4,5,6,7,8,9,10,11,12].map(n => {
                          const v = parseFloat((form.amount || "0").replace(",", "."));
                          const porMes = form.modo === "recorrente" ? v : v / n;
                          return (
                            <option key={n} value={n}>
                              {form.modo === "recorrente"
                                ? `${n} ${n > 1 ? "meses" : "mês"}${v ? ` de ${fmt(porMes)}` : ""}`
                                : `${n}x ${n > 1 && v ? `de ${fmt(porMes)}` : ""}`}
                            </option>
                          );
                        })}
                      </select>
                    </div>
                    <div>
                      <label style={{ fontSize: "0.75rem", fontWeight: 700, color: "#5a4a2a", display: "block", marginBottom: "0.4rem" }}>
                        {parseInt(form.installments) > 1
                          ? (form.modo === "recorrente" ? "Mês da 1ª cobrança" : "Mês da 1ª fatura")
                          : "Mês da fatura"}
                      </label>
                      <input type="month" value={form.dueDate} onChange={e => setForm(f => ({ ...f, dueDate: e.target.value }))} style={inp()} />
                    </div>
                  </div>

                  {/* O total sai do campo, não da cabeça de quem lança. */}
                  {form.amount && parseInt(form.installments) > 1 && (
                    <p style={{ fontSize: "0.72rem", fontWeight: 700, color: "#6a30b8" }}>
                      {form.modo === "recorrente"
                        ? `${form.installments} cobranças de ${fmt(parseFloat(form.amount.replace(",",".")))} — total ${fmt(parseFloat(form.amount.replace(",",".")) * parseInt(form.installments))}`
                        : `${form.installments} parcelas somando ${fmt(parseFloat(form.amount.replace(",",".")))}`}
                    </p>
                  )}
                </div>
              )}
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.4rem" }}>
                  <label style={{ fontSize: "0.75rem", fontWeight: 700, color: "#5a4a2a" }}>Fornecedor</label>
                  <button type="button" onClick={() => setShowSupplierForm(s => !s)} style={{ background: "none", border: "none", color: "#b8891a", fontSize: "0.7rem", fontWeight: 700, cursor: "pointer" }}>+ Novo</button>
                </div>
                {showSupplierForm && <div style={{ display: "flex", gap: "0.5rem", marginBottom: "0.5rem" }}><input type="text" placeholder="Nome do fornecedor" value={newSupplierName} onChange={e => setNewSupplierName(e.target.value)} style={{ ...inp(), flex: 1 }} /><button onClick={handleAddSupplier} style={{ backgroundColor: "#b8891a", color: "#fff", fontWeight: 700, padding: "0 0.875rem", borderRadius: "0.625rem", border: "none", cursor: "pointer", whiteSpace: "nowrap", fontSize: "0.8rem" }}>Salvar</button></div>}
                <select value={form.supplierId} onChange={e => setForm(f => ({ ...f, supplierId: e.target.value }))} style={inp()}><option value="">Sem fornecedor</option>{suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
              </div>
              <div><label style={{ fontSize: "0.75rem", fontWeight: 700, color: "#5a4a2a", display: "block", marginBottom: "0.4rem" }}>Observações</label><textarea rows={2} placeholder="Anotação opcional..." value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} style={{ ...inp(), resize: "vertical" as const }} /></div>
              <div style={{ display: "flex", gap: "0.75rem", marginTop: "0.5rem" }}>
                <button onClick={() => setShowForm(false)} style={{ flex: 1, backgroundColor: "#fff", border: "1px solid rgba(140,100,20,0.2)", color: "#5a4a2a", fontWeight: 700, padding: "0.75rem", borderRadius: "0.75rem", cursor: "pointer" }}>Cancelar</button>
                <button onClick={handleSave} disabled={saving} style={{ flex: 2, backgroundColor: "#b8891a", color: "#fff", fontWeight: 700, padding: "0.75rem", borderRadius: "0.75rem", border: "none", cursor: saving ? "not-allowed" : "pointer", opacity: saving ? 0.7 : 1 }}>{saving ? "Salvando..." : editId ? "Salvar Alterações" : "Lançar Despesa"}</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
