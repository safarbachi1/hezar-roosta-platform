export type IranDivision = {
  id: number;
  source_id: number;
  parent_id: number | null;
  name: string;
  code: string | null;
  division_type: number;
  type_label: string | null;
  source_year: number;
  has_children: boolean | null;
};

type ApiList<T> = {
  data: T[];
  links?: Record<string, string | null>;
  meta?: Record<string, unknown>;
};

export async function getProvinces(): Promise<IranDivision[]> {
  const response = await fetch("/api/v1/geo/provinces");
  if (!response.ok) throw new Error("Could not load provinces");
  const payload: ApiList<IranDivision> = await response.json();
  return payload.data;
}

export async function getChildren(
  parentId: number,
  types?: number[],
  page = 1,
): Promise<ApiList<IranDivision>> {
  const params = new URLSearchParams({ page: String(page), per_page: "100" });
  if (types?.length) params.set("types", types.join(","));

  const response = await fetch(`/api/v1/geo/${parentId}/children?${params}`);
  if (!response.ok) throw new Error("Could not load child divisions");
  return response.json();
}

export async function searchDivisions(
  q: string,
  type?: number,
): Promise<IranDivision[]> {
  const params = new URLSearchParams({ q, limit: "20" });
  if (type !== undefined) params.set("type", String(type));

  const response = await fetch(`/api/v1/geo/search?${params}`);
  if (!response.ok) throw new Error("Could not search divisions");
  const payload: ApiList<IranDivision> = await response.json();
  return payload.data;
}
