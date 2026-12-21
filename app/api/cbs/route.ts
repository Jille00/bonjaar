import { fail, guarded } from "@/lib/respond";

// Consumer price index (2025 = 100) of food and soft drinks, by Statistics Netherlands (CC BY 4.0).
const TABLE = "https://opendata.cbs.nl/ODataApi/odata/86141NED/TypedDataSet";
const FOOD = "CPI010000";
const TIMEOUT = 8000;

type Row = { Bestedingscategorieen: string; Perioden: string; CPI_1: number | null };

/** The official food prices per month. CBS adds a month about once a month. */
export const GET = guarded(async () => {
  const query = new URLSearchParams({
    $format: "json",
    $filter: `Bestedingscategorieen eq '${FOOD}'`,
    $select: "Bestedingscategorieen,Perioden,CPI_1",
  });
  // The timeout also covers reading the answer. Null when CBS is down, too slow or sends something else.
  const answer = await fetch(`${TABLE}?${query}`, { signal: AbortSignal.timeout(TIMEOUT) })
    .then((response) => (response.ok ? (response.json() as Promise<{ value: Row[] }>) : null))
    .catch((error) => {
      console.error("CBS:", error);
      return null;
    });
  if (!answer) return fail("unavailable", 502);
  const { value } = answer;
  const months = value.flatMap(({ Bestedingscategorieen: category, Perioden: period, CPI_1: index }) => {
    // Years are in there too, as "2026JJ00".
    const [, year, month] = /^(\d{4})MM(\d{2})$/.exec(period) ?? [];
    return category.trim() === FOOD && month && index ? [{ month: `${year}-${month}`, index }] : [];
  });
  if (months.length === 0) return fail("unavailable", 502);
  return Response.json({ months }, {
    headers: { "cache-control": "public, max-age=0, s-maxage=43200, stale-while-revalidate=604800" },
  });
});
