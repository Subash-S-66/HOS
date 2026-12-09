const mongoose = require('mongoose');
const { adminOnly } = require('./middleware');

const hexColor = /^#[0-9a-f]{6}$/i;

function parseMap(input) {
  const title = typeof input?.title === 'string' ? input.title.trim() : '';
  const { slots, legend } = input ?? {};
  if (!title || title.length > 80 || !Array.isArray(slots) || slots.length < 1 ||
      slots.length > 100 || !Array.isArray(legend) || legend.length > 100) return null;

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
  router.get('/hive-maps', async (_req, res) => {
    const entries = await maps().find({}, { projection: { title: 1 } })
      .sort({ updatedAt: -1, _id: -1 }).toArray();
    res.json(entries);
  });

  router.get('/hive-maps/:id', async (req, res) => {
    if (!/^[a-f0-9]{24}$/.test(req.params.id)) return res.sendStatus(404);
    const entry = await maps().findOne({ _id: new mongoose.Types.ObjectId(req.params.id) });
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
    const result = await maps().updateOne({ _id }, { $set: { ...entry, updatedAt: new Date() } });
    if (!result.matchedCount) return res.status(404).json({ error: 'Hive map not found.' });
    res.json({ ...entry, _id });
  });
}

module.exports = { mountHiveMaps };
