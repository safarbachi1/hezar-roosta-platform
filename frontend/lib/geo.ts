import { apiFetch } from "./api";
import { GeoDivision } from "./types";

/**
 * Fetches all settlements/villages (type 6) inside every rural district (type 4)
 * of a district (type 3), plus cities (type 5) directly under that district.
 */
export async function fetchVillagesForDistrict(
  districtId: string | number,
  token?: string | null
): Promise<GeoDivision[]> {
  if (!districtId) return [];
  const opts = token !== undefined ? { token } : {};
  const directRes = await apiFetch<GeoDivision[]>(
    `/geo/${districtId}/children?types=4,5,6&per_page=200`,
    opts
  ).catch(() => ({ data: [] as GeoDivision[] }));

  const direct = directRes.data || [];
  const ruralDistricts = direct.filter((d) => d.division_type === 4);
  const directSettlements = direct.filter((d) => d.division_type === 5 || d.division_type === 6);

  if (ruralDistricts.length === 0) {
    return directSettlements.length > 0 ? directSettlements : direct;
  }

  const nestedLists = await Promise.all(
    ruralDistricts.map((rd) =>
      apiFetch<GeoDivision[]>(`/geo/${rd.id}/children?types=6&per_page=200`, opts)
        .then((r) => r.data || [])
        .catch(() => [] as GeoDivision[])
    )
  );

  const merged = new Map<number, GeoDivision>();
  for (const list of nestedLists) {
    for (const item of list) {
      merged.set(item.id, item);
    }
  }
  for (const item of directSettlements) {
    if (!merged.has(item.id)) {
      merged.set(item.id, item);
    }
  }

  return Array.from(merged.values()).sort((a, b) => a.name.localeCompare(b.name, "fa"));
}
