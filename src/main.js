import './styles/app.css';
import './styles/game.css';
import { buildShell, renderSide, renderCrumbs, renderStreak, bumpWords } from './shell/layout.js';
import { renderHome, renderSkill, renderGames } from './shell/home.js';
import { renderGame } from './shell/game-page.js';
import { renderProgress } from './shell/progress.js';
import { renderReport } from './shell/report.js';
import { renderCheck } from './shell/check.js';
import { renderLab } from './shell/lab.js';
import { openSearch } from './shell/search.js';
import { onStats } from './engine/stats.js';
import { mic } from './engine/mic.js';
import { inject } from '@vercel/analytics';
import { injectSpeedInsights } from '@vercel/speed-insights';

inject();
injectSpeedInsights();

const shell = buildShell(document.getElementById('app'));
let cleanup = null;
let route = { name: 'home' };

function parse() {
  const raw = location.hash.replace(/^#\/?/, '');
  const [path, qs] = raw.split('?');
  const [a, b] = path.split('/');
  const query = new URLSearchParams(qs || '');
  if (!a) return { name: 'home', query };
  if (a === 'skill' && b) return { name: 'skill', id: b, query };
  if (a === 'play' && b) return { name: 'play', id: b, query };
  return { name: a, query };
}

async function go() {
  try { await cleanup?.(); } catch (e) { console.error(e); }
  cleanup = null;
  route = parse();
  if (route.name !== 'play' && mic.state === 'on') mic.stop();
  shell.side.classList.remove('open');
  document.querySelector('.app').classList.toggle('playing', route.name === 'play');
  renderSide(shell.side, route);
  renderCrumbs(shell.crumbs, route);
  renderStreak(shell.streak);
  const page = shell.page;
  page.innerHTML = '';
  window.scrollTo(0, 0);
  const views = { home: renderHome, games: renderGames, skill: renderSkill, play: renderGame, progress: renderProgress, report: renderReport, check: renderCheck, lab: renderLab };
  const view = views[route.name] || renderHome;
  cleanup = await view(page, route.id, route.query);
}

window.addEventListener('hashchange', go);
onStats(() => { bumpWords(shell.side); renderStreak(shell.streak); });

// Keep the Kivi text box focused: buttons and links never steal focus on mousedown.
document.addEventListener('mousedown', (e) => {
  if (e.target.closest('button, a, .lvl, [data-nofocus]') && !e.target.closest('.scrim, .modal')) e.preventDefault();
});
document.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openSearch(); }
});
shell.side.addEventListener('click', (e) => { if (e.target.closest('[data-search]')) openSearch(); });

go();
