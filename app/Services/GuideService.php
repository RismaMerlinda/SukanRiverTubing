<?php

namespace App\Services;

use App\Models\Guide;
use App\Models\GuideAssignment;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class GuideService
{
    public function listGuides(): array
    {
        return Guide::withCount('assignments')->orderBy('name')->get()->toArray();
    }

    public function createGuide(array $data): Guide
    {
        $count = Guide::count() + 1;
        $guideCode = sprintf('G-%03d', $count);

        return Guide::create([
            'id' => (string) Str::uuid(),
            'guide_code' => $data['guide_code'] ?? $guideCode,
            'name' => $data['name'],
            'phone' => $data['phone'],
            'rate' => $data['rate'] ?? 100000,
            'status' => $data['status'] ?? 'TERSEDIA',
            'notes' => $data['notes'] ?? null,
        ]);
    }

    public function updateGuide(string $id, array $data): Guide
    {
        $guide = Guide::findOrFail($id);
        $guide->update($data);
        return $guide;
    }

    public function deleteGuide(string $id): void
    {
        $guide = Guide::findOrFail($id);
        $guide->delete();
    }

    public function assignGuide(array $data): GuideAssignment
    {
        return DB::transaction(function () use ($data) {
            $guide = Guide::findOrFail($data['guide_id']);

            $assignment = GuideAssignment::create([
                'id' => (string) Str::uuid(),
                'guide_id' => $guide->id,
                'group_id' => $data['group_id'],
                'schedule_id' => $data['schedule_id'],
                'assignment_date' => $data['assignment_date'],
                'start_time' => $data['start_time'],
                'participant_count' => $data['participant_count'] ?? 7,
                'rate' => $guide->rate,
                'assignment_status' => 'DITUGASKAN',
                'payment_status' => 'BELUM_DIPROSES',
            ]);

            $guide->status = 'DITUGASKAN';
            $guide->save();

            return $assignment->load(['guide', 'group', 'schedule']);
        });
    }

    public function getHonorList(): array
    {
        return GuideAssignment::with(['guide', 'group', 'schedule'])
            ->orderBy('assignment_date', 'desc')
            ->orderBy('start_time', 'desc')
            ->get()
            ->toArray();
    }

    public function updateHonorPayment(string $assignmentId, string $status): GuideAssignment
    {
        $assignment = GuideAssignment::findOrFail($assignmentId);
        $assignment->payment_status = $status;
        if ($status === 'DIBAYAR' && !$assignment->completed_at) {
            $assignment->completed_at = now();
            $assignment->assignment_status = 'SELESAI';
        }
        $assignment->save();

        return $assignment;
    }
}
