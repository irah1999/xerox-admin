<?php

namespace App\Libraries;

class AnnouncementPresenter
{
    public static function url(?string $path): ?string
    {
        return $path ? rtrim((string) env('app.uploadsURL', '/api/uploads'), '/') . '/' . $path : null;
    }

    public static function present(array $r, bool $admin = false): array
    {
        $out = [
            'id'           => (int) $r['id'],
            'slug'         => $r['slug'],
            'title'        => $r['title'],
            'description'  => $r['description'],
            'published_at' => $r['published_at'],
            'image'        => self::url($r['webp_path'] ?: $r['disk_path']),
            'thumb'        => self::url($r['thumb_path'] ?: $r['disk_path']),
            'large'        => self::url($r['large_path'] ?: $r['disk_path']),
        ];
        if ($admin) {
            $out += ['is_published' => (bool) $r['is_published'], 'created_at' => $r['created_at'], 'updated_at' => $r['updated_at']];
        }
        return $out;
    }

    public static function slug(string $title): string
    {
        $s = trim(preg_replace('/[^a-z0-9]+/', '-', strtolower($title)), '-');
        return ($s !== '' ? substr($s, 0, 100) : 'announcement') . '-' . bin2hex(random_bytes(3));
    }
}
