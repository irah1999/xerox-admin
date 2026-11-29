<?php

namespace App\Controllers\Api\Admin;

use App\Controllers\Api\ApiController;
use App\Libraries\Audit;
use App\Libraries\AuthContext;
use App\Libraries\AuthService;
use App\Libraries\CacheVersion;
use App\Libraries\Settings as S;

class Settings extends ApiController
{
    public function show()
    {
        return $this->ok([
            'username'        => AuthContext::$admin['username'],
            'whatsapp_number' => S::get('whatsapp_number', ''),
        ]);
    }

    public function credentials()
    {
        $in  = $this->input();
        $id  = AuthContext::id();
        $db  = db_connect();
        $me  = $db->table('admins')->where('id', $id)->get()->getRowArray();
        $err = [];

        $username = trim((string) ($in['username'] ?? ''));
        $current  = (string) ($in['current_password'] ?? '');
        $new      = (string) ($in['new_password'] ?? '');
        $confirm  = (string) ($in['confirm_password'] ?? '');

        if ($username === '' || mb_strlen($username) > 100) {
            $err['username'] = 'Username is required (max 100 characters).';
        } elseif ($db->table('admins')->where('username', $username)->where('id !=', $id)->countAllResults() > 0) {
            $err['username'] = 'This username is already taken.';
        }
        if ($current === '' || ! password_verify($current, $me['password_hash'])) {
            $err['current_password'] = 'Current password is incorrect.';
        }
        if ($new !== '') {
            if (strlen($new) < 8 || strlen($new) > 72) {
                $err['new_password'] = 'New password must be 8 to 72 characters.';
            } elseif ($new !== $confirm) {
                $err['confirm_password'] = 'Passwords do not match.';
            }
        }
        if ($err) {
            return $this->fail('Validation failed.', 422, $err);
        }

        $upd = ['username' => $username];
        if ($new !== '') {
            $upd['password_hash'] = password_hash($new, PASSWORD_ARGON2ID);
        }
        $db->table('admins')->where('id', $id)->update($upd);
        AuthService::revokeAll($id);
        Audit::log('update', 'admin_credentials', $id, ['username' => $me['username']], ['username' => $username, 'password_changed' => $new !== '']);

        $res = $this->ok(null, 'Login details updated. Please login again.');
        AuthService::clearCookies($res);
        return $res;
    }

    public function whatsapp()
    {
        $num = trim((string) ($this->input()['whatsapp_number'] ?? ''));
        if (! preg_match('/^[6-9][0-9]{9}$/', $num)) {
            return $this->fail('Validation failed.', 422, ['whatsapp_number' => 'Enter a valid 10 digit Indian mobile number.']);
        }
        $old = S::get('whatsapp_number');
        S::set('whatsapp_number', $num);
        CacheVersion::bump();
        Audit::log('update', 'settings', null, ['whatsapp_number' => $old], ['whatsapp_number' => $num]);
        return $this->ok(['whatsapp_number' => $num], 'WhatsApp number updated.');
    }
}
