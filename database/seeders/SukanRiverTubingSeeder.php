<?php

namespace Database\Seeders;

use App\Models\Admin;
use App\Models\Guide;
use App\Models\Schedule;
use App\Models\Setting;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class SukanRiverTubingSeeder extends Seeder
{
    public function run(): void
    {
        // Admin
        if (Admin::count() === 0) {
            Admin::create([
                'id' => (string) Str::uuid(),
                'username' => 'admin',
                'email' => 'admin@sukanrivertubing.com',
                'password' => Hash::make('admin123'),
                'name' => 'Admin Sukan',
                'role' => 'admin',
            ]);
        }

        // Settings
        $settings = [
            'pricePerPerson' => '25000',
            'idealGroupSize' => '7',
            'location' => 'Desa Panembangan, Kec. Cilongok, Kab. Banyumas',
            'whatsapp' => '081234567890',
            'bankName' => 'BCA',
            'bankAccount' => '0123456789',
            'bankHolder' => 'Sukan River Tubing',
        ];

        foreach ($settings as $key => $val) {
            if (!Setting::where('key', $key)->exists()) {
                Setting::create([
                    'id' => (string) Str::uuid(),
                    'key' => $key,
                    'value' => $val,
                ]);
            }
        }

        // Guides
        if (Guide::count() === 0) {
            $guides = [
                ['guide_code' => 'G-001', 'name' => 'Andi Saputra', 'phone' => '081234560001', 'rate' => 100000, 'status' => 'TERSEDIA', 'notes' => 'Pemandu senior, bersertifikat life guard.'],
                ['guide_code' => 'G-002', 'name' => 'Budi Prasetyo', 'phone' => '081234560002', 'rate' => 100000, 'status' => 'DITUGASKAN', 'notes' => 'Menguasai jalur Sungai Sukan sejak 2023.'],
                ['guide_code' => 'G-003', 'name' => 'Candra Wijaya', 'phone' => '081234560003', 'rate' => 120000, 'status' => 'DITUGASKAN', 'notes' => 'Spesialis rombongan besar & anak sekolah.'],
                ['guide_code' => 'G-004', 'name' => 'Deni Kurniawan', 'phone' => '081234560004', 'rate' => 90000, 'status' => 'TIDAK_AKTIF', 'notes' => 'Sedang cuti hingga akhir bulan.'],
                ['guide_code' => 'G-005', 'name' => 'Eko Prabowo', 'phone' => '081234560005', 'rate' => 100000, 'status' => 'TERSEDIA', 'notes' => 'Guide aktif reguler akhir pekan.'],
                ['guide_code' => 'G-006', 'name' => 'Fauzan Aditya', 'phone' => '081234560006', 'rate' => 110000, 'status' => 'TERSEDIA', 'notes' => 'Fotografer air terjun & tubing.'],
            ];

            foreach ($guides as $g) {
                Guide::create(array_merge($g, ['id' => (string) Str::uuid()]));
            }
        }
    }
}
