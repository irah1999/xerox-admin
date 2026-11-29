<?php

namespace App\Controllers\Api\Admin;

use App\Controllers\Api\ApiController;
use App\Libraries\AnnouncementPresenter as P;
use App\Libraries\Audit;
use App\Libraries\AuthContext;
use App\Libraries\CacheVersion;
use App\Libraries\ImageService;

class Announcements extends ApiController
{
    private const SORT = ['id', 'title', 'published_at', 'created_at'];
    public const DESC_MAX = 500;

    private function base()
    {
        return db_connect()->table('announcements a')
            ->select('a.*, m.disk_path, m.thumb_path, m.large_path, m.webp_path')
            ->join('media m', 'm.id = a.media_id')
            ->where('a.deleted_at', null);
    }

    public function index()
    {
        [$page, $limit] = $this->pageParams();
        $g     = $this->request->getGet();
        $sort  = in_array($g['sort'] ?? '', self::SORT, true) ? $g['sort'] : 'published_at';
        $order = strtolower($g['order'] ?? '') === 'asc' ? 'ASC' : 'DESC';

        $apply = function ($b) use ($g) {
            if (($s = trim((string) ($g['search'] ?? ''))) !== '') {
                $b->groupStart()->like('a.title', $s)->orLike('a.description', $s)->groupEnd();
            }
            if (($g['status'] ?? '') === 'published') {
                $b->where('a.is_published', 1);
            } elseif (($g['status'] ?? '') === 'draft') {
                $b->where('a.is_published', 0);
            }
            if ($d = $this->validDate($g['date_from'] ?? null)) {
                $b->where('a.published_at >=', $d . ' 00:00:00');
            }
            if ($d = $this->validDate($g['date_to'] ?? null)) {
                $b->where('a.published_at <=', $d . ' 23:59:59');
            }
            return $b;
        };
        $total = $apply($this->base())->countAllResults();
        $rows  = $apply($this->base())->orderBy("a.$sort", $order)->orderBy('a.id', 'DESC')
            ->limit($limit, ($page - 1) * $limit)->get()->getResultArray();

        return $this->ok(array_map(fn ($r) => P::present($r, true), $rows), '',
            ['page' => $page, 'limit' => $limit, 'total' => $total, 'pages' => (int) ceil($total / $limit)]);
    }

    public function show($id = null)
    {
        $r = $this->base()->where('a.id', (int) $id)->get()->getRowArray();
        return $r ? $this->ok(P::present($r, true)) : $this->fail('Announcement not found.', 404);
    }

    public function create()
    {
        [$data, $err] = $this->validated($this->input());
        $file = $this->request->getFile('image');
        if ($e = ImageService::validate($file)) {
            $err['image'] = $e;
        }
        if ($err) {
            return $this->fail('Validation failed.', 422, $err);
        }

        $db = db_connect();
        $db->transStart();
        $media = ImageService::process($file) + ['created_by' => AuthContext::id()];
        $db->table('media')->insert($media);
        $mediaId = (int) $db->insertID();
        $now = date('Y-m-d H:i:s');
        $db->table('announcements')->insert($data + [
            'slug'         => P::slug($data['title']),
            'media_id'     => $mediaId,
            'published_at' => $now,
            'created_by'   => AuthContext::id(),
            'created_at'   => $now,
            'updated_at'   => $now,
        ]);
        $id = (int) $db->insertID();
        $db->transComplete();
        if (! $db->transStatus()) {
            ImageService::deleteMedia($mediaId);
            return $this->fail('Could not save announcement.', 500);
        }
        CacheVersion::bump();
        Audit::log('create', 'announcement', $id, null, $data);
        return $this->show($id)->setStatusCode(201);
    }

    public function update($id = null)
    {
        $old = $this->base()->where('a.id', (int) $id)->get()->getRowArray();
        if (! $old) {
            return $this->fail('Announcement not found.', 404);
        }
        [$data, $err] = $this->validated($this->input());
        $file = $this->request->getFile('image');
        $hasNew = $file !== null && $file->isValid() && $file->getSize() > 0;
        if ($hasNew && ($e = ImageService::validate($file))) {
            $err['image'] = $e;
        }
        if ($err) {
            return $this->fail('Validation failed.', 422, $err);
        }

        $db   = db_connect();
        $oldMedia = (int) $old['media_id'];
        $upd  = $data + ['updated_by' => AuthContext::id(), 'updated_at' => date('Y-m-d H:i:s')];
        if ($hasNew) {
            $db->table('media')->insert(ImageService::process($file) + ['created_by' => AuthContext::id()]);
            $upd['media_id'] = (int) $db->insertID();
        }
        $db->table('announcements')->where('id', $id)->update($upd);
        if ($hasNew) {
            ImageService::deleteMedia($oldMedia);
        }
        CacheVersion::bump();
        Audit::log('update', 'announcement', (int) $id, ['title' => $old['title'], 'description' => $old['description']], $data);
        return $this->show($id);
    }

    public function delete($id = null)
    {
        $old = $this->base()->where('a.id', (int) $id)->get()->getRowArray();
        if (! $old) {
            return $this->fail('Announcement not found.', 404);
        }
        db_connect()->table('announcements')->where('id', $id)->update([
            'deleted_at' => date('Y-m-d H:i:s'), 'updated_by' => AuthContext::id(),
        ]);
        CacheVersion::bump();
        Audit::log('delete', 'announcement', (int) $id, ['title' => $old['title']]);
        return $this->ok(null, 'Announcement deleted.');
    }

    private function validated(array $in): array
    {
        $in = [
            'title'        => trim((string) ($in['title'] ?? '')),
            'description'  => trim((string) ($in['description'] ?? '')),
            'is_published' => isset($in['is_published']) ? (filter_var($in['is_published'], FILTER_VALIDATE_BOOLEAN) ? 1 : 0) : 1,
        ];
        $v = service('validation')->setRules([
            'title'       => 'required|max_length[25]',
            'description' => 'permit_empty|max_length[' . self::DESC_MAX . ']',
        ]);
        if (! $v->run($in)) {
            return [[], $v->getErrors()];
        }
        return [[
            'title'        => $in['title'],
            'description'  => $in['description'] !== '' ? $in['description'] : null,
            'is_published' => $in['is_published'],
        ], []];
    }
}
