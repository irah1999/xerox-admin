<?php

namespace App\Libraries;

/** Holds the authenticated admin for the current request (set by AuthFilter). */
final class AuthContext
{
    public static ?array $admin = null;

    public static function id(): int
    {
        return (int) (self::$admin['id'] ?? 0);
    }
}
