// Busca por partes do nome: cada palavra digitada precisa ser o começo
// de alguma palavra do nome. Ex.: "felipe" e "souza" encontram "Dr. Felipe Souza".
// Recebe os dois textos já normalizados (minúsculo, sem acento).
function matchesNameSearch(normalizedName, normalizedSearch) {
  if (!normalizedSearch) return true;
  if (!normalizedName) return false;

  const nameWords = normalizedName.split(/[^a-z0-9]+/).filter(Boolean);
  const searchWords = normalizedSearch.split(/[^a-z0-9]+/).filter(Boolean);

  return searchWords.every((searchWord) =>
    nameWords.some((nameWord) => nameWord.startsWith(searchWord)),
  );
}

module.exports = { matchesNameSearch };