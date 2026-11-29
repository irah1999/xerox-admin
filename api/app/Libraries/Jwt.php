<?php

namespace App\Libraries;

use Firebase\JWT\JWT as FJwt;
use Firebase\JWT\Key;

class Jwt
{
    public const ACCESS_TTL  = 900;      // 15 min
    public const REFRESH_TTL = 604800;   // 7 days

    private static function secret(): string
    {
        $s = (string) env('JWT_SECRET', '');
        if (strlen($s) < 32) {
            throw new \RuntimeException('JWT_SECRET must be at least 32 characters.');
        }
        return $s;
    }

    public static function issue(int $adminId): string
    {
        $now = time();
        return FJwt::encode([
            'iss' => 'xerox-admin',
            'sub' => $adminId,
            'iat' => $now,
            'exp' => $now + self::ACCESS_TTL,
        ], self::secret(), 'HS256');
    }

    /** @return int|null admin id, or null when invalid/expired */
    public static function verify(string $token): ?int
    {
        try {
            $d = FJwt::decode($token, new Key(self::secret(), 'HS256'));
            return (int) $d->sub;
        } catch (\Throwable) {
            return null;
        }
    }
}
