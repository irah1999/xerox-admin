<?php

namespace App\Controllers\Api;

use App\Controllers\BaseController;
use CodeIgniter\HTTP\ResponseInterface;

abstract class ApiController extends BaseController
{
    protected function ok(mixed $data = null, string $message = '', array $meta = [], int $status = 200): ResponseInterface
    {
        return $this->response->setStatusCode($status)->setJSON([
            'success' => true,
            'data'    => $data,
            'meta'    => (object) $meta,
            'message' => $message,
            'errors'  => new \stdClass(),
        ]);
    }

    protected function fail(string $message, int $status = 400, array $errors = []): ResponseInterface
    {
        return $this->response->setStatusCode($status)->setJSON([
            'success' => false,
            'data'    => null,
            'meta'    => new \stdClass(),
            'message' => $message,
            'errors'  => (object) $errors,
        ]);
    }

    /** JSON body as array (falls back to form fields for multipart). */
    protected function input(): array
    {
        $ct = strtolower($this->request->getHeaderLine('Content-Type'));
        if (str_contains($ct, 'application/json')) {
            $j = json_decode((string) $this->request->getBody(), true);
            return is_array($j) ? $j : [];
        }
        return $this->request->getPost() ?: [];
    }

    /** Public cacheable JSON with ETag / 304 support. */
    protected function cached(array $payload, int $maxAge = 60): ResponseInterface
    {
        $body = json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        $etag = '"' . md5($body) . '"';
        $this->response->setHeader('ETag', $etag)
            ->setHeader('Cache-Control', "public, max-age=$maxAge, stale-while-revalidate=300");
        if ($this->request->getHeaderLine('If-None-Match') === $etag) {
            return $this->response->setStatusCode(304);
        }
        return $this->response->setContentType('application/json')->setBody($body);
    }

    protected function pageParams(): array
    {
        $limit = (int) ($this->request->getGet('limit') ?? 10);
        $limit = in_array($limit, [10, 25, 50, 100], true) ? $limit : 10;
        $page  = max(1, (int) ($this->request->getGet('page') ?? 1));
        return [$page, $limit];
    }

    protected function validDate(?string $d): ?string
    {
        if ($d && ($dt = \DateTime::createFromFormat('Y-m-d', $d)) && $dt->format('Y-m-d') === $d) {
            return $d;
        }
        return null;
    }
}
