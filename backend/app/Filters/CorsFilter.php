<?php

namespace App\Filters;

use CodeIgniter\Filters\FilterInterface;
use CodeIgniter\HTTP\RequestInterface;
use CodeIgniter\HTTP\ResponseInterface;

/** Strict CORS: only origins listed in app.allowedOrigins, with credentials. */
class CorsFilter implements FilterInterface
{
    private function allowed(RequestInterface $request): ?string
    {
        $origin  = $request->getHeaderLine('Origin');
        $allowed = array_filter(array_map('trim', explode(',', (string) env('app.allowedOrigins', ''))));
        return ($origin !== '' && in_array($origin, $allowed, true)) ? $origin : null;
    }

    private function apply(ResponseInterface $res, string $origin): void
    {
        $res->setHeader('Access-Control-Allow-Origin', $origin)
            ->setHeader('Access-Control-Allow-Credentials', 'true')
            ->setHeader('Vary', 'Origin');
    }

    public function before(RequestInterface $request, $arguments = null)
    {
        if (strtoupper($request->getMethod()) === 'OPTIONS') {
            $res = service('response')->setStatusCode(204);
            if ($origin = $this->allowed($request)) {
                $this->apply($res, $origin);
                $res->setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
                    ->setHeader('Access-Control-Allow-Headers', 'Content-Type, X-CSRF-Token, X-Requested-With')
                    ->setHeader('Access-Control-Max-Age', '600');
            }
            return $res;
        }
    }

    public function after(RequestInterface $request, ResponseInterface $response, $arguments = null)
    {
        if ($origin = $this->allowed($request)) {
            $this->apply($response, $origin);
        }
    }
}
