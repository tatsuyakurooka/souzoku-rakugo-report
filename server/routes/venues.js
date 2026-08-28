import { Router } from 'express';
import { requireAuth, requireRole, canEdit } from '../lib/auth.js';
import { listVenues, readVenue, writeVenue } from '../lib/storage.js';

const router = Router();

function statusLabel(value) {
  const map = {
    '': '未確認',
    need: '必要（持込）',
    local: '現地調達',
    venue: '会場提供',
    skip: '不要',
  };
  return map[value] || value || '未確認';
}

function flattenItems(master, state) {
  const rows = [];
  const items = state?.items || {};

  const pushItem = (section, group, item, isVenue) => {
    const s = items[item.id] || {};
    const must = typeof s.must === 'boolean' ? s.must : !!item.must;
    rows.push({
      section,
      group,
      id: item.id,
      name: item.name,
      note: item.note || '',
      must,
      checked: !!s.checked,
      status: isVenue ? '' : (s.status || ''),
      statusLabel: isVenue ? (s.memo ? '記入あり' : '未記入') : statusLabel(s.status),
      memo: s.memo || '',
      isVenue,
    });
  };

  master.venueChecks.items.forEach((item) => {
    pushItem(master.venueChecks.title, '', item, true);
  });

  master.sections.forEach((sec) => {
    sec.groups.forEach((g) => {
      g.items.forEach((item) => pushItem(sec.title, g.name, item, false));
    });
  });

  return rows;
}

router.get('/', requireAuth, async (_req, res) => {
  const venues = await listVenues();
  res.json({ venues });
});

router.get('/:id', requireAuth, async (req, res) => {
  const venue = await readVenue(req.params.id);
  if (!venue) return res.status(404).json({ error: '会場が見つかりません' });
  res.json(venue);
});

router.put('/:id', requireAuth, async (req, res) => {
  if (!canEdit(req.session.user.role)) {
    return res.status(403).json({ error: '編集権限がありません' });
  }

  const existing = await readVenue(req.params.id);
  if (!existing) return res.status(404).json({ error: '会場が見つかりません' });

  const { name, master, state, expectedUpdatedAt } = req.body || {};
  if (expectedUpdatedAt && existing.updatedAt && expectedUpdatedAt !== existing.updatedAt) {
    return res.status(409).json({
      error: '他のユーザーが先に更新しました。再読み込みしてください',
      venue: existing,
    });
  }

  const updated = {
    ...existing,
    name: name ?? existing.name,
    master: master ?? existing.master,
    state: state ?? existing.state,
    updatedAt: new Date().toISOString(),
    updatedBy: req.session.user.id,
  };

  await writeVenue(req.params.id, updated);
  res.json(updated);
});

router.get('/:id/export', requireAuth, async (req, res) => {
  const venue = await readVenue(req.params.id);
  if (!venue) return res.status(404).json({ error: '会場が見つかりません' });

  const format = req.query.format || 'json';
  if (format === 'csv') {
    const rows = flattenItems(venue.master, venue.state);
    const header = ['セクション', 'グループ', '項目ID', '項目名', '下見必須', '確認済', '判定', 'メモ'];
    const lines = [header.join(',')];
    rows.forEach((r) => {
      lines.push([
        r.section,
        r.group,
        r.id,
        r.name,
        r.must ? 'はい' : 'いいえ',
        r.checked ? 'はい' : 'いいえ',
        r.isVenue ? r.memo : r.statusLabel,
        r.isVenue ? '' : r.memo,
      ].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','));
    });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${venue.id}_checklist.csv"`);
    return res.send('\uFEFF' + lines.join('\n'));
  }

  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${venue.id}_checklist.json"`);
  res.json({
    venue: { id: venue.id, name: venue.name },
    master: venue.master,
    state: venue.state,
    exportedAt: new Date().toISOString(),
  });
});

router.post('/:id/import', requireAuth, requireRole('admin', 'inputter'), async (req, res) => {
  const existing = await readVenue(req.params.id);
  if (!existing) return res.status(404).json({ error: '会場が見つかりません' });

  const { state, master, merge } = req.body || {};
  const updated = { ...existing };

  if (master && merge !== 'state-only') {
    updated.master = master;
  }
  if (state) {
    updated.state = state;
  }

  updated.updatedAt = new Date().toISOString();
  updated.updatedBy = req.session.user.id;
  await writeVenue(req.params.id, updated);
  res.json(updated);
});

export default router;
