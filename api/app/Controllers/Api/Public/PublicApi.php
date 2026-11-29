<?php

namespace App\Controllers\Api\Public;

use App\Controllers\Api\ApiController;
use App\Libraries\AnnouncementPresenter as P;
use App\Libraries\CacheVersion;
use App\Libraries\Settings;

class PublicApi extends ApiController
{
    private function feedBase()
    {
        return db_connect()->table('announcements a')
            ->select('a.*, m.disk_path, m.thumb_path, m.large_path, m.webp_path')
            ->join('media m', 'm.id = a.media_id')
            ->where('a.is_published', 1)->where('a.deleted_at', null);
    }

    private function remember(string $key, int $ttl, callable $fn): array
    {
        $k = CacheVersion::key($key);
        $v = cache($k);
        if ($v === null) {
            $v = $fn();
            cache()->save($k, $v, $ttl);
        }
        return $v;
    }

    public function featured()
    {
        $data = $this->remember('featured', 300, fn () => array_map(
            fn ($r) => P::present($r),
            $this->feedBase()->orderBy('a.published_at', 'DESC')->orderBy('a.id', 'DESC')->limit(5)->get()->getResultArray()
        ));
        return $this->cached(['success' => true, 'data' => $data, 'meta' => new \stdClass(), 'message' => '', 'errors' => new \stdClass()]);
    }

    public function index()
    {
        $limit  = min(20, max(1, (int) ($this->request->getGet('limit') ?? 10)));
        $search = mb_substr(trim((string) $this->request->getGet('search')), 0, 60);
        $cursor = (string) $this->request->getGet('cursor');

        $after = null;
        if ($cursor !== '') {
            $parts = explode('|', (string) base64_decode(strtr($cursor, '-_', '+/'), true));
            if (count($parts) === 2 && strtotime($parts[0]) !== false && ctype_digit($parts[1])) {
                $after = [$parts[0], (int) $parts[1]];
            } else {
                return $this->fail('Invalid cursor.', 422);
            }
        }

        $ttl  = $search !== '' ? 60 : ($after === null ? 120 : 60);
        $data = $this->remember("feed|$limit|$search|$cursor", $ttl, function () use ($limit, $search, $after) {
            $b = $this->feedBase();
            if ($search !== '') {
                $b->groupStart()->like('a.title', $search)->orLike('a.description', $search)->groupEnd();
            }
            if ($after) {
                // keyset pagination (no OFFSET): (published_at, id) < (cursor)
                $db = db_connect();
                $b->where('(a.published_at, a.id) < (' . $db->escape($after[0]) . ', ' . (int) $after[1] . ')', null, false);
            }
            $rows = $b->orderBy('a.published_at', 'DESC')->orderBy('a.id', 'DESC')->limit($limit + 1)->get()->getResultArray();
            $more = count($rows) > $limit;
            $rows = array_slice($rows, 0, $limit);
            $next = null;
            if ($more && $rows) {
                $l    = end($rows);
                $next = rtrim(strtr(base64_encode($l['published_at'] . '|' . $l['id']), '+/', '-_'), '=');
            }
            return ['items' => array_map(fn ($r) => P::present($r), $rows), 'next_cursor' => $next, 'has_more' => $more];
        });
        return $this->cached(['success' => true, 'data' => $data['items'],
            'meta' => ['next_cursor' => $data['next_cursor'], 'has_more' => $data['has_more']], 'message' => '', 'errors' => new \stdClass()], 60);
    }

    public function show($slug = '')
    {
        $r = $this->feedBase()->where('a.slug', $slug)->get()->getRowArray();
        if (! $r) {
            return $this->fail('Announcement not found.', 404);
        }
        return $this->cached(['success' => true, 'data' => P::present($r), 'meta' => new \stdClass(), 'message' => '', 'errors' => new \stdClass()]);
    }

    public function config()
    {
        $data = $this->remember('config', 3600, fn () => [
            'whatsapp_number'  => Settings::get('whatsapp_number', ''),
            'shop_name'        => Settings::get('shop_name', ''),
            'message_template' => Settings::get('whatsapp_message_template', 'Vanakkam I want to apply for: {title}. Link: {link}'),
            'site_url'         => rtrim((string) env('app.siteURL', ''), '/'),
        ]);
        return $this->cached(['success' => true, 'data' => $data, 'meta' => new \stdClass(), 'message' => '', 'errors' => new \stdClass()]);
    }

    /** HTML with Open Graph tags for crawlers (WhatsApp/Facebook previews); humans get redirected to the SPA. */
    public function og($slug = '')
    {
        $r    = $this->feedBase()->where('a.slug', $slug)->get()->getRowArray();
        $site = rtrim((string) env('app.siteURL', ''), '/');
        if (! $r) {
            return $this->response->setStatusCode(404)->setBody('Not found');
        }
        $e     = fn ($s) => htmlspecialchars((string) $s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
        $url   = $site . '/a/' . rawurlencode($r['slug']);
        $img   = $site . (P::url($r['large_path'] ?: $r['disk_path']) ?? '');
        $desc  = $r['description'] ?: 'Latest TN Govt exam & job announcements';
        $html  = '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>' . $e($r['title']) . '</title>'
            . '<meta name="description" content="' . $e($desc) . '">'
            . '<meta property="og:type" content="article"><meta property="og:title" content="' . $e($r['title']) . '">'
            . '<meta property="og:description" content="' . $e($desc) . '"><meta property="og:image" content="' . $e($img) . '">'
            . '<meta property="og:url" content="' . $e($url) . '"><meta name="twitter:card" content="summary_large_image">'
            . '<meta http-equiv="refresh" content="0;url=' . $e($url) . '"></head><body><a href="' . $e($url) . '">' . $e($r['title']) . '</a></body></html>';
        return $this->response->setContentType('text/html')->setHeader('Cache-Control', 'public, max-age=300')->setBody($html);
    }
}
