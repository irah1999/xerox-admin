<?php

namespace App\Database\Seeds;

use CodeIgniter\Database\Seeder;

/** Seeds the single admin from .env, only when `admins` is empty. */
class AdminSeeder extends Seeder
{
    public function run(): void
    {
        if ($this->db->table('admins')->countAllResults() > 0) {
            echo "admins table not empty - skipped.\n";
            return;
        }
        $this->db->table('admins')->insert([
            'username'      => env('ADMIN_SEED_USERNAME', 'hari@gmail.com'),
            'name'          => 'Admin',
            'password_hash' => password_hash((string) env('ADMIN_SEED_PASSWORD', 'hari@123'), PASSWORD_ARGON2ID),
            'created_at'    => date('Y-m-d H:i:s'),
        ]);
        echo "Admin created.\n";
    }
}
