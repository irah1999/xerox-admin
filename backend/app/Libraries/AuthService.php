<?php

namespace App\Libraries;

use CodeIgniter\HTTP\ResponseInterface;

class AuthService
{
    public static function secure(): bool
    {
        return filter_var(env('app.cookieSecure', false), FILTER_VALIDATE_BOOLEAN);
    }

    private static function cookie(ResponseInterface $res, string $name, string $value, int $ttl, bool $httpOnly): void
    {
        $res->setCookie([
            'name'     => $name,
            'value'    => $value,
            'expire'   => $ttl,
            'path'     => '/',
            'secure'   => self::secure(),
            'httponly' => $httpOnly,
            'samesite' => 'Strict',
            'prefix'   => '',
            'domain'   => '',
        ]);
    }

    /** Issue access + refresh + csrf cookies. $familyId reused on rotation. */
    public static function startSession(ResponseInterface $res, int $adminId, ?string $familyId = null): void
    {
        $refresh = bin2hex(random_bytes(64));
        db_connect()->table('refresh_tokens')->insert([
            'admin_id'   => $adminId,
            'family_id'  => $familyId ?? bin2hex(random_bytes(16)),
            'token_hash' => hash('sha256', $refresh),
            'user_agent' => mb_substr((string) service('request')->getUserAgent(), 0, 255),
            'ip'         => service('request')->getIPAddress(),
            'expires_at' => date('Y-m-d H:i:s', time() + Jwt::REFRESH_TTL),
            'created_at' => date('Y-m-d H:i:s'),
        ]);
        self::cookie($res, 'access_token', Jwt::issue($adminId), Jwt::ACCESS_TTL, true);
        self::cookie($res, 'refresh_token', $refresh, Jwt::REFRESH_TTL, true);
        self::cookie($res, 'csrf_token', bin2hex(random_bytes(24)), Jwt::REFRESH_TTL, false);
    }

    public static function clearCookies(ResponseInterface $res): void
    {
        foreach (['access_token', 'refresh_token', 'csrf_token'] as $n) {
            self::cookie($res, $n, '', -3600, $n !== 'csrf_token');
        }
    }

    public static function revokeAll(int $adminId): void
    {
        db_connect()->table('refresh_tokens')->where('admin_id', $adminId)->where('revoked_at', null)
            ->update(['revoked_at' => date('Y-m-d H:i:s')]);
    }
}
