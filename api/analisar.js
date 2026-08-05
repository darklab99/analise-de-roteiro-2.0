// api/analisar.js
// Função de backend (roda no servidor da Vercel, não no navegador do usuário).
// Guarda a chave da API em segredo — o usuário final nunca vê ela.

const GEMINI_MODEL = "gemini-2.5-flash-lite"; // modelo mais barato, bom custo-benefício
const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

const MAX_ROTEIROS = 5;

async function chamarGemini(prompt, apiKey) {
  const resposta = await fetch(`${GEMINI_URL}?key=${apiKey}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
    }),
  });

  if (!resposta.ok) {
    const erro = await resposta.text();
    throw new Error(`Erro na API do Gemini (${resposta.status}): ${erro}`);
  }

  const dados = await resposta.json();
  const texto = dados?.candidates?.[0]?.content?.parts?.map((p) => p.text).join("") || "";
  if (!texto) throw new Error("A IA não retornou nenhum texto.");
  return texto;
}

function montarPromptAnalise(roteiros) {
  const blocos = roteiros
    .map((r, i) => `### ROTEIRO ${i + 1} — ${r.nome}\n${r.texto}`)
    .join("\n\n");

  return `Você é um analista de roteiros de vídeo especializado em identificar padrões de canal.

Abaixo estão ${roteiros.length} roteiro(s) do mesmo canal. Analise-os e identifique, com o máximo de
detalhes possível, o PADRÃO e a ESTRUTURA que se repete entre eles.

Sua análise deve cobrir, sempre que aplicável:

1. **Estrutura geral** — em quantos blocos/partes o roteiro é dividido (ex: hook, introdução,
   desenvolvimento, clímax, CTA, encerramento), na ordem em que aparecem.
2. **Hook/abertura** — como cada roteiro prende a atenção nos primeiros segundos.
3. **Tom e estilo de linguagem** — vocabulário, formalidade, gírias/regionalismos, pessoa gramatical, ritmo.
4. **Personagens/narrador** — quem fala, como é caracterizado.
5. **Desenvolvimento/corpo** — como a história evolui, timing aproximado de cada parte.
6. **CTA (call to action)** — onde aparece, como é formulado.
7. **Encerramento** — como o roteiro fecha.
8. **Elementos recorrentes** — frases ou construções que se repetem entre os roteiros (o "DNA" do canal).
9. **Tamanho/proporção** — proporção aproximada de cada bloco no roteiro total.

Seja específico e cite trechos curtos como exemplo de cada padrão. Organize a resposta em Markdown.

${blocos}`;
}

function montarPromptReplicar(analise, tema) {
  return `Com base na análise de padrão de roteiro abaixo, crie um PROMPT PRONTO PARA USO que,
quando executado, gere um novo roteiro seguindo exatamente essa mesma estrutura, tom e formato —
mas sobre um tema novo.

O prompt final deve:
- Poder ser copiado e colado diretamente em outra conversa com uma IA para gerar o roteiro.
- Descrever a estrutura de blocos, o tom, o estilo de linguagem e o CTA identificados.
- Não repetir a análise inteira — só as instruções necessárias para replicar o padrão.

TEMA DO NOVO ROTEIRO: ${tema || "[A DEFINIR PELO USUÁRIO]"}

ANÁLISE DE PADRÃO:
${analise}`;
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ erro: "Método não permitido." });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ erro: "Chave da API não configurada no servidor." });
  }

  try {
    const { modo, roteiros, analise, tema } = req.body;

    if (modo === "analise") {
      if (!Array.isArray(roteiros) || roteiros.length === 0) {
        return res.status(400).json({ erro: "Envie pelo menos 1 roteiro." });
      }
      const lista = roteiros.slice(0, MAX_ROTEIROS);
      const prompt = montarPromptAnalise(lista);
      const resultado = await chamarGemini(prompt, apiKey);
      return res.status(200).json({ resultado });
    }

    if (modo === "replicar") {
      if (!analise) {
        return res.status(400).json({ erro: "Falta a análise original." });
      }
      const prompt = montarPromptReplicar(analise, tema);
      const resultado = await chamarGemini(prompt, apiKey);
      return res.status(200).json({ resultado });
    }

    return res.status(400).json({ erro: "Modo inválido." });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ erro: e.message || "Erro interno." });
  }
}
