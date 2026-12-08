<?php

namespace IranGeo\LaravelDivisions\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use IranGeo\LaravelDivisions\Enums\DivisionType;

class IranDivisionResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $type = DivisionType::tryFrom((int) $this->division_type);

        return [
            'id' => (int) $this->id,
            'source_id' => (int) $this->source_id,
            'parent_id' => $this->parent_id === null ? null : (int) $this->parent_id,
            'name' => $this->name,
            'code' => $this->code,
            'division_type' => (int) $this->division_type,
            'type_label' => $type?->label(),
            'source_year' => (int) $this->source_year,
            'has_children' => isset($this->children_count)
                ? ((int) $this->children_count > 0)
                : null,
        ];
    }
}
