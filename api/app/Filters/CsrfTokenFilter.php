<?php

namespace App\Filters;

use CodeIgniter\Filters\FilterInterface;
use CodeIgniter\HTTP\RequestInterface;
use CodeIgniter\HTTP\ResponseInterface;

/** Double-submit CSRF: X-CSRF-Token header must equal the csrf_token cookie. */
class CsrfTokenFilter implements FilterInterface
{
    public function before(RequestInterface $request, $arguments = null)
    {
        if (in_array(strtoupper($request->getMethod()), ['GET', 'HEAD', 'OPTIONS'], true)) {
            return;
        }
        $cookie = (string) $request->getCookie('csrf_token');
        $header = $request->getHeaderLine('X-CSRF-Token');
        if ($cookie === '' || $header === '' || ! hash_equals($cookie, $header)) {
            return service('response')->setStatusCode(403)->setJSON([
                'success' => false, 'message' => 'Invalid CSRF token.', 'errors' => new \stdClass(),
            ]);
        }
    }

    public function after(RequestInterface $request, ResponseInterface $response, $arguments = null)
    {
    }
}
