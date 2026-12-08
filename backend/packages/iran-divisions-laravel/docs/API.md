# API Reference

Base URL: `/api/v1/geo`

| Method | Path | Query |
|---|---|---|
| GET | `/provinces` | `year` |
| GET | `/search` | `q`, `type`, `parent_id`, `limit`, `year` |
| GET | `/meta` | `year` |
| GET | `/{id}` | `year` |
| GET | `/{id}/children` | `types`, `per_page`, `page`, `year` |
| GET | `/{id}/path` | `year` |
| GET | `/{id}/descendants` | `types`, `limit`, `year` |

Types:
- 0 country
- 1 province
- 2 county
- 3 district
- 4 rural district
- 5 city
- 6 settlement
- 7 urban zone

`children` is paginated. `search` returns at most 100 records. `descendants` returns at most 10,000 records.

All routes are read-only. Default middleware is Laravel's `api` group; adjust `iran-divisions.middleware` if your application uses a different public API stack.
