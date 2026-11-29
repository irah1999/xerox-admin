<?php

namespace App\Controllers\Api\Admin;

use App\Controllers\Api\ApiController;
use App\Libraries\Audit;
use App\Libraries\AuthContext;
use App\Libraries\AuthService;

class Auth extends ApiController
{
    private const MAX_FAILS = 5;
    private const LOCK_MIN  = 15;

    public function login()
    {
        $ip = $this->request->getIPAddress();
        // 10 login requests / 10 minutes / IP
        if (service('throttler')->check('login_' . md5($ip), 10, 600) === false) {
            return $this->fail('Too many attempts. Try again later.', 429);
        }

        $in       = $this->input();
        $username = trim((string) ($in['username'] ?? ''));
        $password = (string) ($in['password'] ?? '');
        if ($username === '' || $password === '' || strlen($username) > 100 || strlen($password) > 72) {
            return $this->fail('Invalid credentials.', 401);
        }

        $db    = db_connect();
        $admin = $db->table('admins')->where('username', $username)->where('is_active', 1)->get()->getRowArray();

        if ($admin && $admin['locked_until'] && strtotime($admin['locked_until']) > time()) {
            return $this->fail('Account temporarily locked. Try again later.', 423);
        }

        $valid = $admin && password_verify($password, $admin['password_hash']);
        $db->table('login_attempts')->insert([
            'username' => $username, 'ip' => $ip, 'success' => $valid ? 1 : 0, 'created_at' => date('Y-m-d H:i:s'),
        ]);

        if (! $valid) {
            if ($admin) {
                $fails = $admin['failed_attempts'] + 1;
                $db->table('admins')->where('id', $admin['id'])->update([
                    'failed_attempts' => $fails >= self::MAX_FAILS ? 0 : $fails,
                    'locked_until'    => $fails >= self::MAX_FAILS ? date('Y-m-d H:i:s', time() + self::LOCK_MIN * 60) : null,
                ]);
            }
            return $this->fail('Invalid credentials.', 401);
        }

        $now = date('Y-m-d H:i:s');
        $db->table('admins')->where('id', $admin['id'])->update([
            'failed_attempts' => 0, 'locked_until' => null, 'last_login_at' => $now,
            'last_login_ip'   => inet_pton($ip) ?: null,
        ]);
        AuthContext::$admin = ['id' => $admin['id']];
        Audit::log('login', 'admin', (int) $admin['id']);

        $res = $this->ok($this->profile($admin['id']), 'Logged in.');
        AuthService::startSession($res, (int) $admin['id']);
        return $res;
    }

    public function refresh()
    {
        $token = (string) $this->request->getCookie('refresh_token');
        $db    = db_connect();
        $row   = $token !== '' ? $db->table('refresh_tokens')->where('token_hash', hash('sha256', $token))->get()->getRowArray() : null;

        $deny = function () {
            $res = $this->fail('Session expired.', 401);
            AuthService::clearCookies($res);
            return $res;
        };
        if (! $row) {
            return $deny();
        }
        if ($row['revoked_at']) {
            // Reuse of a rotated token -> revoke whole family
            $db->table('refresh_tokens')->where('family_id', $row['family_id'])->where('revoked_at', null)
                ->update(['revoked_at' => date('Y-m-d H:i:s')]);
            return $deny();
        }
        if (strtotime($row['expires_at']) < time()) {
            return $deny();
        }
        $active = $db->table('admins')->where('id', $row['admin_id'])->where('is_active', 1)->countAllResults();
        if (! $active) {
            return $deny();
        }

        $db->table('refresh_tokens')->where('id', $row['id'])->update(['revoked_at' => date('Y-m-d H:i:s')]);
        $res = $this->ok(null, 'Refreshed.');
        AuthService::startSession($res, (int) $row['admin_id'], $row['family_id']);
        return $res;
    }

    public function logout()
    {
        $token = (string) $this->request->getCookie('refresh_token');
        if ($token !== '') {
            db_connect()->table('refresh_tokens')->where('token_hash', hash('sha256', $token))
                ->update(['revoked_at' => date('Y-m-d H:i:s')]);
        }
        $res = $this->ok(null, 'Logged out.');
        AuthService::clearCookies($res);
        return $res;
    }

    public function me()
    {
        return $this->ok($this->profile(AuthContext::id()));
    }

    private function profile(int $id): array
    {
        return db_connect()->table('admins')->select('id, username, name, last_login_at')
            ->where('id', $id)->get()->getRowArray();
    }
}
