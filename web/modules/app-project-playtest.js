import { t } from '../i18n/index.js';

const phases = {
  waiting: '等待游戏启动', playing: '试玩中', paused: '试玩已暂停',
  stopping: '正在结束试玩', finished: '试玩已结束', incomplete: '试玩未完成',
};
const clock = ms => [Math.floor(ms / 60000), Math.floor(ms / 1000) % 60]
  .map(n => String(n).padStart(2, '0')).join(':');

export function renderProjectPlaytest(el, { enabled, canStart, timeoutMs, current }) {
  const button = el('projectBuildPlaytest'), hint = el('projectBuildPlaytestHint');
  button.hidden = hint.hidden = !enabled;
  button.disabled = !canStart;
  hint.textContent = enabled ? t('持续试玩最长 {0} 分钟，每秒汇总一次。关闭游戏窗口即可结束，期间不读写存档。', timeoutMs / 60000) : '';
  const view = enabled && current?.playtest;
  el('projectBuildPlaytestPanel').hidden = !view;
  el('projectBuildPlaytestTime').textContent = !view ? '' : t('{0} · 实际 {1} · 游戏内 {2}',
    t(phases[view.phase] || phases.incomplete), clock(view.wallMs), clock(view.gameMs));
  el('projectBuildPlaytestCounts').textContent = !view?.sceneId ? '' : t('{0} · 第 {1} 次进入场景 · 发布 {2} 个事件 · {3} 次状态变更 · {4} 项待处理',
    current.title, view.visits, view.events, view.stateChanges, view.pending);
  el('projectBuildPlaytestRecent').textContent = !view?.samples ? '' : t('最近事件 {0} · 最近变更 {1} · 保留最近 {2} 次采样，共 {3} 次',
    view.lastEvent ?? '—', view.lastState ?? '—', view.retained, view.samples);
}


export const playtestMarkup = `    <section id="projectBuildPlaytestPanel" class="build-playtest" hidden>
      <strong id="projectBuildPlaytestTime"></strong>
      <div id="projectBuildPlaytestCounts"></div>
      <div id="projectBuildPlaytestRecent" class="build-hint"></div>
    </section>`;
