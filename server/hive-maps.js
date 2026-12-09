const mongoose = require('mongoose');
const { adminOnly, readAdmin } = require('./middleware');

const hexColor = /^#[0-9a-f]{6}$/i;

function parseMap(input) {
  const title = typeof input?.title === 'string' ? input.title.trim() : '';
  const { slots, legend } = input ?? {};
  if (!title || title.length > 80 || !Array.isArray(slots) || slots.length < 1 ||
      slots.length > 36 || !Array.isArray(legend) || legend.length > 36) return null;

  const validMember = member => member === null || (
    typeof member?.name === 'string' && member.name.trim().length > 0 &&
    member.name.trim().length <= 40 && typeof member.color === 'string' && hexColor.test(member.color)
  );
  const validRole = role => typeof role?.color === 'string' && hexColor.test(role.color) &&
    typeof role.description === 'string' && role.description.trim().length <= 160;
  if (!slots.every(validMember) || !legend.every(validRole)) return null;

  const cleanSlots = slots.map(member => member && ({
    name: member.name.trim(), color: member.color.toLowerCase(),
  }));
  const colors = new Set(cleanSlots.filter(Boolean).map(member => member.color));
  const descriptions = new Map(legend.map(role => [role.color.toLowerCase(), role.description.trim()]));
  return {
    title,
    slots: cleanSlots,
    legend: [...colors].map(color => ({ color, description: descriptions.get(color) ?? '' })),
  };
}

function mountHiveMaps(router) {
  const maps = () => mongoose.connection.db.collection('hivemaps');
  async function visibilityFilter(req) {
    return await readAdmin(req) ? {} : { hidden: { $ne: true } };
  }

  router.get('/hive-maps', async (req, res) => {
    const entries = await maps().find(await visibilityFilter(req), { projection: { title: 1, hidden: 1 } })
      .sort({ updatedAt: -1, _id: -1 }).toArray();
    res.json(entries);
  });

  router.get('/hive-maps/:id', async (req, res) => {
    if (!/^[a-f0-9]{24}$/.test(req.params.id)) return res.sendStatus(404);
    const entry = await maps().findOne({
      _id: new mongoose.Types.ObjectId(req.params.id),
      ...await visibilityFilter(req),
    });
    if (!entry) return res.status(404).json({ error: 'Hive map not found.' });
    res.json(entry);
  });

  router.post('/hive-maps', adminOnly, async (req, res) => {
    const entry = parseMap(req.body);
    if (!entry) return res.status(422).json({ error: 'Check the map name, spots and color descriptions.' });
    const { insertedId } = await maps().insertOne({ ...entry, updatedAt: new Date() });
    res.status(201).json({ ...entry, _id: insertedId });
  });

  router.put('/hive-maps/:id', adminOnly, async (req, res) => {
    if (!/^[a-f0-9]{24}$/.test(req.params.id)) return res.sendStatus(404);
    const entry = parseMap(req.body);
    if (!entry) return res.status(422).json({ error: 'Check the map name, spots and color descriptions.' });
    const _id = new mongoose.Types.ObjectId(req.params.id);
    const saved = await maps().findOneAndUpdate({ _id }, { $set: { ...entry, updatedAt: new Date() } }, {
      returnDocument: 'after',
    });
    if (!saved) return res.status(404).json({ error: 'Hive map not found.' });
    res.json(saved);
  });

  router.patch('/hive-maps/:id', adminOnly, async (req, res) => {
    if (!/^[a-f0-9]{24}$/.test(req.params.id)) return res.sendStatus(404);
    const hidden = req.body?.hidden;
    if (typeof hidden !== 'boolean') return res.status(422).json({ error: 'Choose whether to hide this map.' });
    const _id = new mongoose.Types.ObjectId(req.params.id);
    const saved = await maps().findOneAndUpdate({ _id }, { $set: { hidden } }, {
      returnDocument: 'after',
      projection: { title: 1, hidden: 1 },
    });
    if (!saved) return res.status(404).json({ error: 'Hive map not found.' });
    res.json(saved);
  });

  router.delete('/hive-maps/:id', adminOnly, async (req, res) => {
    if (!/^[a-f0-9]{24}$/.test(req.params.id)) return res.sendStatus(404);
    const _id = new mongoose.Types.ObjectId(req.params.id);
    const result = await maps().deleteOne({ _id });
    if (!result.deletedCount) return res.status(404).json({ error: 'Hive map not found.' });
    res.sendStatus(204);
  });
}

module.exports = { mountHiveMaps };
