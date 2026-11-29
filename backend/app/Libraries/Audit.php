<?php

namespace App\Libraries;

class Audit
{
    public static function log(string $action, string $entity, ?int $entityId = null, ?array $old = null, ?array $new = null): void
    {
        try {
            db_connect()->table('audit_logs')->insert([
                'admin_id'   => AuthContext::id() ?: null,
                'action'     => $action,
                'entity'     => $entity,
                'entity_id'  => $entityId,
                'old_values' => $old !== null ? json_encode($old, JSON_UNESCAPED_UNICODE) : null,
                'new_values' => $new !== null ? json_encode($new, JSON_UNESCAPED_UNICODE) : null,
                'ip'         => service('request')->getIPAddress(),
                'created_at' => date('Y-m-d H:i:s'),
            ]);
        } catch (\Throwable $e) {
            log_message('error', 'Audit failed: ' . $e->getMessage());
        }
    }
}
