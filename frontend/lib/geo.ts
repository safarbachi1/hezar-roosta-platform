import { apiFetch } from "./api";
import { GeoDivision } from "./types";

export const IRAN_PROVINCE_COORDS: Record<string, { lat: number; lng: number }> = {
  "آذربایجان شرقی": { lat: 38.0792, lng: 46.2887 },
  "آذربایجان غربی": { lat: 37.5527, lng: 45.0761 },
  "اردبیل": { lat: 38.2498, lng: 48.2933 },
  "اصفهان": { lat: 32.6546, lng: 51.668 },
  "البرز": { lat: 35.84, lng: 50.9391 },
  "ایلام": { lat: 33.6374, lng: 46.4227 },
  "بوشهر": { lat: 28.9234, lng: 50.8203 },
  "تهران": { lat: 35.6892, lng: 51.389 },
  "چهارمحال و بختیاری": { lat: 32.3256, lng: 50.8644 },
  "خراسان جنوبی": { lat: 32.8663, lng: 59.2211 },
  "خراسان رضوی": { lat: 36.2605, lng: 59.6168 },
  "خراسان شمالی": { lat: 37.4747, lng: 57.329 },
  "خوزستان": { lat: 31.3183, lng: 48.6706 },
  "زنجان": { lat: 36.6736, lng: 48.4787 },
  "سمنان": { lat: 35.5729, lng: 53.3971 },
  "سیستان و بلوچستان": { lat: 29.4963, lng: 60.8629 },
  "فارس": { lat: 29.5918, lng: 52.5837 },
  "قزوین": { lat: 36.2797, lng: 50.0049 },
  "قم": { lat: 34.6416, lng: 50.8746 },
  "کردستان": { lat: 35.3219, lng: 46.9862 },
  "کرمان": { lat: 30.2839, lng: 57.0834 },
  "کرمانشاه": { lat: 34.3142, lng: 47.065 },
  "کهگیلویه و بویراحمد": { lat: 30.6682, lng: 51.588 },
  "گلستان": { lat: 36.8427, lng: 54.4439 },
  "گیلان": { lat: 37.2808, lng: 49.5832 },
  "لرستان": { lat: 33.4878, lng: 48.3558 },
  "مازندران": { lat: 36.5659, lng: 53.0586 },
  "مرکزی": { lat: 34.0954, lng: 49.7013 },
  "هرمزگان": { lat: 27.1865, lng: 56.2808 },
  "همدان": { lat: 34.799, lng: 48.515 },
  "یزد": { lat: 31.8974, lng: 54.3569 },
};

export function getProvinceCoords(name?: string | null): { lat: number; lng: number } | null {
  if (!name) return null;
  const norm = name.replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/\s+/g, " ").trim();
  if (IRAN_PROVINCE_COORDS[norm]) return IRAN_PROVINCE_COORDS[norm];
  const key = Object.keys(IRAN_PROVINCE_COORDS).find((k) => norm.includes(k) || k.includes(norm));
  return key ? IRAN_PROVINCE_COORDS[key] : null;
}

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
