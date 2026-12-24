/*
 * Muse PRO: how the weekly usage is drawn, in the page and in the popup.
 */
(function (root) {
  'use strict';

  const MP = (root.MusePro = root.MusePro || {});
  const { el, icon, moment, percent, relative, t, language } = MP.dom;
  const { WEEK } = MP.quota;
  const NS = 'http://www.w3.org/2000/svg';

  function svg(tag, attributes, ...children) {
    const node = document.createElementNS(NS, tag);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
    node.append(...children);
    return node;
  }

  /** Small ring for the sidebar button: how much of the week is gone. */
  function ring(stored, size = 18) {
    const value = stored && !stored.unlimited ? stored.percentUsed : 0;
    const circle = (name, extra = {}) => svg('circle', { class: name, cx: 9, cy: 9, r: 7.4, pathLength: 100, ...extra });
    return svg('svg', {
      class: 'mp-ring', viewBox: '0 0 18 18', width: size, height: size, 'aria-hidden': 'true', 'data-level': MP.quota.level(stored),
    }, circle('mp-ring-track'), circle('mp-ring-value', { 'stroke-dasharray': `${value} 100`, transform: 'rotate(-90 9 9)' }));
  }

  /** One sentence about what the numbers mean. */
  function sentence(stored, now) {
    const view = MP.quota.outlook(stored, now);
    switch (view.state) {
      case 'unlimited': return t('usageUnlimited');
      case 'full': return stored.resetAt ? t('usageFull', moment(stored.resetAt)) : t('usageFullNoDate');
      case 'reset': return t('usageReset');
      case 'short': return t('usageShort', moment(view.runsOutAt));
      case 'ok': return t('usageOk', moment(stored.resetAt));
      default: return stored.resetAt ? t('usageResets', moment(stored.resetAt)) : t('usageNoDate');
    }
  }

  /** A meter against the weekly limit, with a mark for an even pace. */
  function meter(stored, now) {
    const { percentUsed } = stored;
    const { expected } = MP.quota.outlook(stored, now);
    return el('div', {
      class: 'mp-meter',
      role: 'meter',
      'aria-valuemin': 0,
      'aria-valuemax': 100,
      'aria-valuenow': percentUsed,
      'aria-label': t('usageLabel'),
      'data-level': MP.quota.level(stored),
    },
    el('div', { class: 'mp-meter-fill', style: { width: `${percentUsed}%` } }),
    expected !== undefined && el('div', { class: 'mp-meter-pace', title: t('usagePace', percent(expected)), style: { left: `${expected}%` } }));
  }

  /**
   * @param options.onRefresh  shows a refresh button
   * @param options.chart      adds the line of the week
   */
  function card(stored, { now = Date.now(), onRefresh = null, chart = false } = {}) {
    const refresh = onRefresh && el('button', {
      type: 'button', class: 'mp-icon-button', 'aria-label': t('refreshUsage'), title: t('refreshUsage'), on: { click: onRefresh },
    }, icon('refresh', 15));
    if (!stored) {
      return el('section', { class: 'mp-usage' },
        el('div', { class: 'mp-usage-top' }, el('h3', {}, t('usageTitle')), refresh),
        el('p', { class: 'mp-usage-note' }, t('usageEmpty')));
    }
    const week = MP.quota.currentWeek(stored);
    return el('section', { class: 'mp-usage' },
      el('div', { class: 'mp-usage-top' },
        el('h3', {}, t('usageTitle')),
        stored.plan && el('span', { class: 'mp-usage-plan' }, stored.plan),
        refresh),
      stored.unlimited
        ? null
        : [
          el('p', { class: 'mp-usage-value' }, el('strong', {}, percent(stored.percentUsed)), ' ', t('usageUsed')),
          meter(stored, now),
        ],
      el('p', { class: 'mp-usage-note' }, sentence(stored, now)),
      chart && stored.resetAt && week.length > 1 ? line(week, stored, now) : null,
      el('p', { class: 'mp-usage-age' }, t('usageAge', relative(stored.capturedAt, now))));
  }

  /** Usage since the last reset. The dashed line is an even pace to compare with. */
  function line(points, stored, now) {
    const box = { width: 320, height: 118, left: 34, right: 10, top: 8, bottom: 20 };
    const start = stored.resetAt - WEEK;
    const x = (time) => box.left + ((time - start) / WEEK) * (box.width - box.left - box.right);
    const y = (pct) => box.height - box.bottom - (pct / 100) * (box.height - box.top - box.bottom);
    const all = [{ t: start, pct: 0 }, ...points, { t: Math.min(now, stored.resetAt), pct: stored.percentUsed }];
    const path = all.map((point, i) => `${i ? 'L' : 'M'}${x(point.t).toFixed(1)} ${y(point.pct).toFixed(1)}`).join('');
    const last = all[all.length - 1];

    const drawing = svg('svg', { viewBox: `0 0 ${box.width} ${box.height}`, class: 'mp-chart', role: 'img' });
    drawing.setAttribute('aria-label', t('chartLabel', percent(stored.percentUsed)));
    for (const pct of [0, 50, 100]) {
      const label = svg('text', { class: 'mp-chart-text', x: box.left - 6, y: y(pct) + 3.5, 'text-anchor': 'end' });
      label.textContent = percent(pct);
      drawing.append(svg('line', { class: pct ? 'mp-chart-grid' : 'mp-chart-base', x1: box.left, x2: box.width - box.right, y1: y(pct), y2: y(pct) }), label);
    }
    const day = new Intl.DateTimeFormat(language(), { weekday: 'short' });
    for (let i = 0; i < 7; i += 1) {
      const label = svg('text', { class: 'mp-chart-text', x: x(start + (i + 0.5) * (WEEK / 7)), y: box.height - 5, 'text-anchor': 'middle' });
      label.textContent = day.format(start + (i + 0.5) * (WEEK / 7)).replace('.', '');
      drawing.append(label);
    }
    drawing.append(
      svg('line', { class: 'mp-chart-pace', x1: x(start), y1: y(0), x2: x(stored.resetAt), y2: y(100) }),
      svg('path', { class: 'mp-chart-area', d: `${path}L${x(last.t).toFixed(1)} ${y(0)}L${x(start).toFixed(1)} ${y(0)}Z` }),
      svg('path', { class: 'mp-chart-line', d: path }),
      svg('circle', { class: 'mp-chart-dot', cx: x(last.t), cy: y(last.pct), r: 4 }));

    const cross = svg('g', { class: 'mp-chart-cross', visibility: 'hidden' },
      svg('line', { y1: box.top, y2: y(0) }), svg('circle', { r: 4 }));
    drawing.append(cross);
    const tip = el('div', { class: 'mp-chart-tip', role: 'status', hidden: true });
    const figure = el('figure', { class: 'mp-chart-box', tabindex: '0', 'aria-label': t('chartLabel', percent(stored.percentUsed)) },
      drawing, tip, el('figcaption', {}, el('span', { class: 'mp-key' }), t('chartUsage'), el('span', { class: 'mp-key mp-key-dashed' }), t('chartPace')));

    let index = all.length - 1;
    function show(next) {
      index = Math.min(all.length - 1, Math.max(0, next));
      const point = all[index];
      const [rule, dot] = cross.children;
      rule.setAttribute('x1', x(point.t));
      rule.setAttribute('x2', x(point.t));
      dot.setAttribute('cx', x(point.t));
      dot.setAttribute('cy', y(point.pct));
      cross.setAttribute('visibility', 'visible');
      tip.replaceChildren(el('strong', {}, percent(point.pct)), ` ${moment(point.t)}`);
      tip.hidden = false;
      tip.style.left = `${(x(point.t) / box.width) * 100}%`;
      tip.toggleAttribute('data-end', x(point.t) > box.width * 0.6);
    }
    function clear() {
      cross.setAttribute('visibility', 'hidden');
      tip.hidden = true;
    }
    figure.addEventListener('pointermove', (event) => {
      const area = drawing.getBoundingClientRect();
      const time = start + (((event.clientX - area.left) / area.width) * box.width - box.left) / (box.width - box.left - box.right) * WEEK;
      let nearest = 0;
      all.forEach((point, i) => { if (Math.abs(point.t - time) < Math.abs(all[nearest].t - time)) nearest = i; });
      show(nearest);
    });
    figure.addEventListener('pointerleave', clear);
    figure.addEventListener('focus', () => figure.matches(':focus-visible') && show(all.length - 1));
    figure.addEventListener('blur', clear);
    figure.addEventListener('keydown', (event) => {
      const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
      if (!step) return;
      event.preventDefault();
      show(index + step);
    });
    return figure;
  }

  MP.usageView = Object.freeze({ ring, card, sentence });
})(globalThis);
