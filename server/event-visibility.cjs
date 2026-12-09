function publicEventFilter(now) {
  return {
    hidden: false,
    archived: { $ne: true },
    endsAt: { $gt: now },
  };
}

module.exports = { publicEventFilter };
