import type { KitData } from './review.ts';

/**
 * A single offline HTML page: the trainer reads, grades, and downloads a JSON file
 * for `pnpm review:import`. Answers are kept in the browser between sessions.
 */
export function kitHtml(data: KitData, generatedAt: string) {
  // `<` is escaped so that no content can close the script element.
  const json = JSON.stringify({ ...data, generatedAt }).replace(
    /</g,
    '\\u003c',
  );
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Kompri — kit de relecture</title>
<style>
:root{--ink:#0f1222;--muted:#4b5068;--line:#e2e3ee;--bg:#f6f6fb;--raised:#fff;--accent:#5a43df;--soft:#ece9ff;--ok:#0f7a4a;--warn:#a15c00;--bad:#b42318;font-family:system-ui,-apple-system,"Segoe UI",sans-serif;color-scheme:light}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);line-height:1.6}
header{position:sticky;top:0;z-index:2;background:var(--raised);border-bottom:1px solid var(--line);padding:12px 16px}
.bar{max-width:1100px;margin:auto;display:flex;flex-wrap:wrap;gap:12px;align-items:center}
.bar h1{font-size:1.1rem;margin:0 auto 0 0}
main{max-width:1100px;margin:auto;padding:16px}
input[type=text],textarea{font:inherit;border:1px solid var(--line);border-radius:8px;padding:8px;background:#fff;width:100%}
button{font:inherit;font-weight:600;border:0;border-radius:8px;padding:8px 14px;background:var(--accent);color:#fff;cursor:pointer}
button.secondary{background:var(--soft);color:var(--accent)}
.tabs{display:flex;gap:8px;margin:8px 0 16px}.tabs button[aria-pressed=false]{background:var(--soft);color:var(--accent)}
.card{background:var(--raised);border:1px solid var(--line);border-radius:14px;margin:0 0 16px;overflow:hidden}
.card>summary{cursor:pointer;padding:14px 16px;display:flex;gap:12px;align-items:center;list-style:none}
.card>summary::-webkit-details-marker{display:none}
.card>summary .t{flex:1}.card>summary small{display:block;color:var(--muted)}
.state{font-size:.8rem;font-weight:700;border-radius:99px;padding:2px 10px;background:var(--line);color:var(--muted);white-space:nowrap}
.state.done{background:#dcf5e8;color:var(--ok)}
.body{padding:0 16px 16px;border-top:1px solid var(--line)}
article{max-width:75ch}article pre,pre.code{background:#11142a;color:#e8e8f4;padding:12px;border-radius:8px;overflow:auto;font-size:.85rem;white-space:pre}
article code{background:var(--soft);padding:1px 4px;border-radius:4px;font-size:.9em}article pre code{background:none;padding:0}
article table{border-collapse:collapse}article th,article td{border:1px solid var(--line);padding:4px 8px}
.callout{border-left:4px solid var(--accent);background:var(--soft);padding:4px 12px;border-radius:6px;margin:12px 0}
.callout-warning{border-color:var(--warn);background:#fff4e0}.callout-solution{border-color:var(--ok);background:#e8f7ef}
fieldset{border:1px solid var(--line);border-radius:10px;margin:12px 0;padding:10px 12px}legend{font-weight:700;padding:0 4px}
label.choice{display:flex;gap:8px;align-items:flex-start;padding:4px 0;cursor:pointer}
.turn{margin:8px 0;padding:8px 12px;border-radius:10px;max-width:85%;white-space:pre-wrap}
.turn.examiner{background:var(--soft)}.turn.learner{background:#e9f6ff;margin-left:auto}
.turn b{display:block;font-size:.75rem;text-transform:uppercase;color:var(--muted)}
.verdict{font-weight:700}.verdict.PASSED{color:var(--ok)}.verdict.FAILED{color:var(--bad)}
.help{color:var(--muted);font-size:.9rem}.private{border-left:4px solid var(--bad);padding-left:10px}
@media print{header,.tabs,button{display:none}}
</style>
</head>
<body>
<header><div class="bar">
<h1>Kompri — kit de relecture</h1>
<label>Ton nom <input type="text" id="reviewer" autocomplete="name" style="width:14rem"></label>
<span id="progress" class="help" aria-live="polite"></span>
<button type="button" id="download">Télécharger mes relectures</button>
</div></header>
<main>
<p class="help">Lis chaque leçon et chaque oral, puis donne ton avis. Tes réponses sont gardées dans ce navigateur ; quand tu as fini (ou pour faire une pause), télécharge le fichier et envoie-le à l’équipe. Pour les oraux, note comme un examinateur humain : uniquement ce que l’apprenant a démontré dans ses réponses. La note attendue n’est pas affichée, pour ne pas t’influencer.</p>
<div class="tabs" role="group" aria-label="Partie à relire">
<button type="button" data-tab="lessons" aria-pressed="true"></button>
<button type="button" data-tab="references" aria-pressed="false"></button>
</div>
<section id="lessons"></section>
<section id="references" hidden></section>
</main>
<script id="data" type="application/json">${json}</script>
<script>
(() => {
  const data = JSON.parse(document.getElementById('data').textContent);
  const storeKey = 'kompri-review:' + data.generatedAt;
  let state = { reviewer: '', lessons: {}, references: {} };
  try { state = Object.assign(state, JSON.parse(localStorage.getItem(storeKey) || '{}')); } catch {}
  const save = () => { try { localStorage.setItem(storeKey, JSON.stringify(state)); } catch {} refresh(); };
  const el = (tag, props = {}, children = []) => {
    const node = Object.assign(document.createElement(tag), props);
    for (const child of [].concat(children)) node.append(child);
    return node;
  };
  const reviewer = document.getElementById('reviewer');
  reviewer.value = state.reviewer;
  reviewer.addEventListener('input', () => { state.reviewer = reviewer.value; save(); });

  const lessonVerdicts = [['ok', 'Juste et clair : à publier telle quelle'], ['minor', 'Corrections mineures (formulation, détail)'], ['major', 'Corrections importantes (erreur, manque, exemple faux)']];
  const lessonDone = (id) => !!state.lessons[id]?.verdict;
  const referenceDone = (ref) => ref.criteria.every((c) => Number.isInteger(state.references[ref.id]?.scores?.[c.id]));

  const badges = new Map();
  const badge = (key, done) => { const b = badges.get(key); if (b) { b.textContent = done ? 'Relu' : 'À relire'; b.className = 'state' + (done ? ' done' : ''); } };

  const lessonRoot = document.getElementById('lessons');
  for (const lesson of data.lessons) {
    const st = badges.set('l:' + lesson.id, el('span')).get('l:' + lesson.id);
    const article = el('article'); article.innerHTML = lesson.html;
    const sources = el('ul', {}, lesson.sources.map((s) => el('li', {}, el('a', { href: s.url, textContent: s.title, target: '_blank', rel: 'noopener noreferrer' }))));
    const choices = el('fieldset', {}, [el('legend', { textContent: 'Ton avis sur la leçon' })]);
    for (const [value, text] of lessonVerdicts) {
      const input = el('input', { type: 'radio', name: 'l-' + lesson.id, value, checked: state.lessons[lesson.id]?.verdict === value });
      input.addEventListener('change', () => { (state.lessons[lesson.id] ??= {}).verdict = value; save(); });
      choices.append(el('label', { className: 'choice' }, [input, text]));
    }
    const comment = el('textarea', { rows: 4, placeholder: 'Ce qui est faux, imprécis ou manquant, avec le passage concerné.', value: state.lessons[lesson.id]?.comment ?? '' });
    comment.addEventListener('input', () => { (state.lessons[lesson.id] ??= {}).comment = comment.value; save(); });
    choices.append(el('label', {}, ['Commentaire', comment]));
    lessonRoot.append(el('details', { className: 'card' }, [
      el('summary', {}, [el('span', { className: 't' }, [lesson.title, el('small', { textContent: lesson.skillTitle + ' — ' + lesson.summary })]), st]),
      el('div', { className: 'body' }, [article, el('h3', { textContent: 'Sources' }), sources, choices]),
    ]));
  }

  const refRoot = document.getElementById('references');
  for (const ref of data.references) {
    const st = badges.set('r:' + ref.id, el('span')).get('r:' + ref.id);
    const saved = (state.references[ref.id] ??= { scores: {}, comments: {}, comment: '' });
    const instructions = el('article'); instructions.innerHTML = ref.instructionsHtml;
    const parts = [
      el('details', {}, [el('summary', { textContent: 'Consigne du défi' }), instructions]),
    ];
    if (ref.notesHtml) {
      const notes = el('article', { className: 'private' }); notes.innerHTML = ref.notesHtml;
      parts.push(el('details', {}, [el('summary', { textContent: 'Notes d’examinateur (confidentielles)' }), notes]));
    }
    parts.push(el('h3', { textContent: 'Travail soumis' }), el('pre', { className: 'code', textContent: ref.submission }));
    parts.push(el('h3', { textContent: 'Oral' }), ...ref.transcript.map((t) => el('div', { className: 'turn ' + t.speaker }, [el('b', { textContent: t.speaker === 'examiner' ? 'Examinateur' : 'Apprenant' }), t.text])));
    const total = el('p', { className: 'verdict' });
    const update = () => {
      const scores = ref.criteria.map((c) => saved.scores[c.id]);
      if (scores.some((s) => !Number.isInteger(s))) { total.textContent = 'Note chaque critère pour voir le verdict.'; total.className = 'verdict'; return; }
      const sum = scores.reduce((a, b) => a + b, 0), max = ref.criteria.reduce((a, c) => a + c.maxScore, 0);
      const verdict = !scores.includes(0) && sum / max >= ref.passRatio ? 'PASSED' : 'FAILED';
      total.textContent = sum + ' / ' + max + ' — ' + (verdict === 'PASSED' ? 'compétence validée' : 'non validée') + ' (seuil ' + Math.round(ref.passRatio * 100) + ' %, aucun critère à 0)';
      total.className = 'verdict ' + verdict;
    };
    parts.push(el('h3', { textContent: 'Ta notation' }));
    for (const criterion of ref.criteria) {
      const set = el('fieldset', {}, [el('legend', { textContent: criterion.description + ' (' + criterion.maxScore + ' pts)' })]);
      const levels = criterion.levels ?? Array.from({ length: criterion.maxScore + 1 }, (_, score) => ({ score, description: '' }));
      for (const level of levels) {
        const input = el('input', { type: 'radio', name: 'r-' + ref.id + '-' + criterion.id, value: level.score, checked: saved.scores[criterion.id] === level.score });
        input.addEventListener('change', () => { saved.scores[criterion.id] = level.score; update(); save(); });
        set.append(el('label', { className: 'choice' }, [input, el('span', {}, [el('b', { textContent: level.score + ' ' }), level.description])]));
      }
      const why = el('input', { type: 'text', placeholder: 'Justification : ce que l’apprenant a dit (facultatif)', value: saved.comments[criterion.id] ?? '' });
      why.addEventListener('input', () => { saved.comments[criterion.id] = why.value; save(); });
      set.append(why);
      parts.push(set);
    }
    const comment = el('textarea', { rows: 3, placeholder: 'Remarque générale sur cet oral ou sur la grille (facultatif).', value: saved.comment });
    comment.addEventListener('input', () => { saved.comment = comment.value; save(); });
    parts.push(total, el('label', {}, ['Remarque', comment]));
    update();
    refRoot.append(el('details', { className: 'card' }, [
      el('summary', {}, [el('span', { className: 't' }, [ref.id, el('small', { textContent: ref.challengeTitle })]), st]),
      el('div', { className: 'body' }, parts),
    ]));
  }

  const tabs = document.querySelectorAll('[data-tab]');
  for (const tab of tabs) tab.addEventListener('click', () => {
    for (const other of tabs) { other.setAttribute('aria-pressed', String(other === tab)); document.getElementById(other.dataset.tab).hidden = other !== tab; }
  });

  function refresh() {
    const lessons = data.lessons.filter((l) => lessonDone(l.id)).length;
    const refs = data.references.filter(referenceDone).length;
    for (const l of data.lessons) badge('l:' + l.id, lessonDone(l.id));
    for (const r of data.references) badge('r:' + r.id, referenceDone(r));
    tabs[0].textContent = 'Leçons (' + lessons + ' / ' + data.lessons.length + ')';
    tabs[1].textContent = 'Oraux de référence (' + refs + ' / ' + data.references.length + ')';
    document.getElementById('progress').textContent = (lessons + refs) + ' élément(s) relu(s)';
  }
  refresh();

  document.getElementById('download').addEventListener('click', () => {
    if (state.reviewer.trim().length < 2) { alert('Indique ton nom avant de télécharger.'); reviewer.focus(); return; }
    const file = {
      kind: 'kompri-review', version: 1, reviewer: state.reviewer.trim(),
      date: new Date().toISOString().slice(0, 10),
      lessons: data.lessons.filter((l) => lessonDone(l.id)).map((l) => ({ id: l.id, verdict: state.lessons[l.id].verdict, comment: state.lessons[l.id].comment ?? '' })),
      references: data.references.filter(referenceDone).map((r) => ({ id: r.id, comment: state.references[r.id].comment ?? '', criteria: r.criteria.map((c) => ({ criterionId: c.id, score: state.references[r.id].scores[c.id], comment: state.references[r.id].comments[c.id] ?? '' })) })),
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' }));
    el('a', { href: url, download: 'relecture-' + file.reviewer.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + file.date + '.json' }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
})();
</script>
</body>
</html>
`;
}
