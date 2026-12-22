export default defineEventHandler((event) =>
  readMessages(String(getQuery(event).room)),
);
