// Shared by the signup API and the attendance board.
function participationOpensAt(event) {
  const start = new Date(event.startsAt ?? event.date);
  if (!event.votingEnabled) return start;
  const daysBefore = event.votingStartsBeforeDays ?? -1;
  if (daysBefore === -1) return new Date(event.createdAt ?? 0);
  return new Date(start.getTime() - daysBefore * 86_400_000);
}

module.exports = { participationOpensAt };
