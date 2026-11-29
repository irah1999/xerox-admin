<?php

namespace App\Libraries;

class Settings
{
    public static function get(string $key, ?string $default = null): ?string
    {
        $row = db_connect()->table('settings')->where('setting_key', $key)->get()->getRowArray();
        return $row['setting_value'] ?? $default;
    }

    public static function set(string $key, string $value): void
    {
        db_connect()->query(
            'INSERT INTO settings (setting_key, setting_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)',
            [$key, $value]
        );
    }
}
