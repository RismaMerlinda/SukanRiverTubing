<?php

use App\Models\Group;
use App\Models\Reservation;
use App\Services\GroupingService;
use App\Services\SlotCapacityService;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::transaction(function () {
            $groupingService = app(GroupingService::class);

            // Normalize legacy group statuses before full recalculation
            Group::where('status', 'MENUNGGU')->update(['status' => 'MENUNGGU_PENGELOMPOKAN']);
            Group::where('status', 'LENGKAP')->update(['status' => 'KELOMPOK_LENGKAP']);

            foreach (Group::lockForUpdate()->get() as $group) {
                $groupingService->syncGroupAndMembers($group);
            }

            // Recalculate ungrouped reservations so none carry legacy TERKELOMPOK or SIAP_BERANGKAT
            Reservation::with('groupMember')
                ->lockForUpdate()
                ->chunkById(100, function ($reservations) {
                    foreach ($reservations as $res) {
                        if ($res->groupMember) {
                            continue;
                        }
                        if (in_array($res->reservation_status, SlotCapacityService::INACTIVE_RESERVATION_STATUSES, true)) {
                            $target = 'BATAL';
                        } elseif ($res->reservation_status === 'SELESAI') {
                            $target = 'SELESAI';
                        } elseif ((int) $res->participant_count >= 7) {
                            $target = 'KELOMPOK_LENGKAP';
                        } else {
                            $target = 'MENUNGGU_PENGELOMPOKAN';
                        }

                        if ($res->grouping_status !== $target) {
                            $res->grouping_status = $target;
                            $res->save();
                        }
                    }
                });
        });
    }

    public function down(): void
    {
        // Non-destructive status normalization migration
    }
};
