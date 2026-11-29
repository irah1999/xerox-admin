<?php

namespace App\Commands;

use CodeIgniter\CLI\BaseCommand;
use CodeIgniter\CLI\CLI;

class ResetAdminPassword extends BaseCommand
{
    protected $group       = 'Admin';
    protected $name        = 'admin:reset-password';
    protected $description = 'Reset the (single) admin password.';
    protected $usage       = 'admin:reset-password <new-password>';

    public function run(array $params)
    {
        $pw = $params[0] ?? CLI::prompt('New password (min 8)');
        if (strlen($pw) < 8) {
            CLI::error('Password must be at least 8 characters.');
            return;
        }
        $db = db_connect();
        $db->table('admins')->update(['password_hash' => password_hash($pw, PASSWORD_ARGON2ID), 'failed_attempts' => 0, 'locked_until' => null]);
        $db->table('refresh_tokens')->where('revoked_at', null)->update(['revoked_at' => date('Y-m-d H:i:s')]);
        CLI::write('Password reset. All sessions revoked.', 'green');
    }
}
