<?php

namespace App\Libraries;

/** Versioned cache keys: bump() = instant invalidation of every public cache entry. */
class CacheVersion
{
    private const KEY = 'pub_cache_version';

    public static function current(): int
    {
        return (int) (cache(self::KEY) ?: 1);
    }

    public static function bump(): void
    {
        cache()->save(self::KEY, self::current() + 1, 31536000);
    }

    public static function key(string $suffix): string
    {
        return 'pub_v' . self::current() . '_' . md5($suffix);
    }
}
