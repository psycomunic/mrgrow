/**
 * O que o olhinho reconhece sozinho como dado.
 *
 * Nome de cliente não tem forma própria, então quem o exibe marca com
 * `data-dado`. Já valor, percentual, telefone e e-mail se reconhecem pelo
 * texto: assim uma tela nova nasce coberta, sem depender de alguém lembrar.
 */

/* Datas, horas e anos não são segredo, e têm dígitos demais para passar. */
const TEMPO = /\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}(\/\d{2,4})?|\d{1,2}:\d{2}|(?<![\d.,])20\d{2}(?![\d.,]*\d)/g;

const DADO = [
  /R\$\s*[-−]?\s*\d/,
  /\d\s*%/,
  /\d[.,]\d/, // milhar ou decimal
  /\d\s*(mil|mi|bi|tri)\b/i,
  /\dx\b/, // múltiplo: "4x"
  /\d{4,}/, // telefone, documento, milhar sem ponto
  /\S@\S+\.\S/, // e-mail
  /(^|\s)@\w/, // Instagram
];

export function ehDado(texto: string, { celula = false, numerico = false } = {}) {
  const t = texto.trim();
  if (!/[\p{L}\d]/u.test(t)) return false;
  /* Tabela é onde os dados moram: ali, na dúvida, esconde. */
  if (celula) return true;
  if (/R\$\s*[-−]?\s*\d/.test(t)) return true;
  const limpo = t.replace(TEMPO, " ");
  if (DADO.some((r) => r.test(limpo))) return true;
  return numerico && /\d/.test(limpo);
}

export const CHAVE_DADOS = "mrg-dados";

/**
 * Roda antes da primeira pintura: o painel sempre chega coberto.
 *
 * Mostrar vale só para a aba aberta, e passar pelo login esquece a escolha.
 * Se o armazenamento falhar, fica coberto: errar para esse lado não expõe
 * ninguém numa gravação.
 */
export const SCRIPT_SIGILO = `(function(){var p=location.pathname,v=false;try{if(p.indexOf("/entrar")===0)sessionStorage.removeItem(${JSON.stringify(CHAVE_DADOS)});v=sessionStorage.getItem(${JSON.stringify(CHAVE_DADOS)})==="visiveis"}catch(e){}if(p.indexOf("/painel")===0&&!v)document.documentElement.dataset.sigilo="1"})()`;
