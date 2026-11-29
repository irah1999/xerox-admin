<?php

namespace App\Libraries;

use CodeIgniter\HTTP\Files\UploadedFile;

/**
 * Secure announcement image pipeline:
 * validate (ext + real MIME + decode + size) -> re-encode (strips EXIF/payloads)
 * -> original / webp / 400px thumb / 1200px large, random filenames.
 */
class ImageService
{
    private const EXT  = ['jpg', 'jpeg', 'png', 'gif'];
    private const MIME = ['image/jpeg', 'image/png', 'image/gif'];
    public const MAX_BYTES = 2 * 1024 * 1024;
    private const MAX_DIM = 4000;

    /** @return string|null error message */
    public static function validate(?UploadedFile $f): ?string
    {
        if ($f === null || ! $f->isValid() || $f->hasMoved()) {
            return 'Image is required.';
        }
        if ($f->getSize() > self::MAX_BYTES) {
            return 'Image must be 2 MB or smaller.';
        }
        $ext = strtolower($f->getClientExtension());
        if (! in_array($ext, self::EXT, true)) {
            return 'Only JPEG, JPG, PNG or GIF images are allowed.';
        }
        $path = $f->getRealPath();
        $mime = (new \finfo(FILEINFO_MIME_TYPE))->file($path);
        if (! in_array($mime, self::MIME, true)) {
            return 'File content is not a valid image.';
        }
        $info = @getimagesize($path);
        if ($info === false) {
            return 'File content is not a valid image.';
        }
        if ($info[0] > self::MAX_DIM || $info[1] > self::MAX_DIM) {
            return 'Image dimensions must be 4000x4000 px or smaller.';
        }
        return null;
    }

    /** @return array media row data (without created_by) */
    public static function process(UploadedFile $f): array
    {
        $src  = $f->getRealPath();
        $mime = (new \finfo(FILEINFO_MIME_TYPE))->file($src);
        $img  = match ($mime) {
            'image/jpeg' => imagecreatefromjpeg($src),
            'image/png'  => imagecreatefrompng($src),
            'image/gif'  => imagecreatefromgif($src),
        };
        if (! $img) {
            throw new \RuntimeException('Could not decode image.');
        }
        if ($mime === 'image/jpeg' && function_exists('exif_read_data')) {
            $exif = @exif_read_data($src);
            $rot  = [3 => 180, 6 => -90, 8 => 90][$exif['Orientation'] ?? 0] ?? 0;
            if ($rot) {
                $img = imagerotate($img, $rot, 0) ?: $img;
            }
        }
        imagepalettetotruecolor($img);
        imagealphablending($img, true);
        imagesavealpha($img, true);

        $sub  = date('Y/m');
        $dir  = FCPATH . 'uploads/' . $sub;
        if (! is_dir($dir) && ! mkdir($dir, 0755, true) && ! is_dir($dir)) {
            throw new \RuntimeException('Upload directory not writable.');
        }
        $name = bin2hex(random_bytes(16));
        $w    = imagesx($img);
        $h    = imagesy($img);

        // Original re-encoded (gif -> png to stay safe; animation not kept)
        [$ext, $outMime] = match ($mime) {
            'image/jpeg' => ['jpg', 'image/jpeg'],
            default      => ['png', 'image/png'],
        };
        $orig = "$sub/$name.$ext";
        $ext === 'jpg' ? imagejpeg($img, FCPATH . "uploads/$orig", 85) : imagepng($img, FCPATH . "uploads/$orig", 6);

        $webp = $thumb = $large = null;
        if (function_exists('imagewebp')) {
            imagewebp($img, FCPATH . "uploads/$sub/$name.webp", 82);
            $webp = "$sub/$name.webp";
            foreach ([400 => 'thumb', 1200 => 'large'] as $width => $var) {
                $scaled = $w > $width ? imagescale($img, $width, -1, IMG_BICUBIC) : $img;
                imagewebp($scaled, FCPATH . "uploads/$sub/{$name}_$width.webp", 80);
                $$var = "$sub/{$name}_$width.webp";
                if ($scaled !== $img) {
                    imagedestroy($scaled);
                }
            }
        }
        imagedestroy($img);

        return [
            'disk_path'     => $orig,
            'original_name' => mb_substr($f->getClientName(), 0, 255),
            'mime'          => $outMime,
            'size_bytes'    => filesize(FCPATH . "uploads/$orig"),
            'width'         => $w,
            'height'        => $h,
            'thumb_path'    => $thumb,
            'large_path'    => $large,
            'webp_path'     => $webp,
            'created_at'    => date('Y-m-d H:i:s'),
        ];
    }

    public static function deleteMedia(int $mediaId): void
    {
        $db  = db_connect();
        $row = $db->table('media')->where('id', $mediaId)->get()->getRowArray();
        if (! $row) {
            return;
        }
        foreach (['disk_path', 'thumb_path', 'large_path', 'webp_path'] as $c) {
            if ($row[$c]) {
                @unlink(FCPATH . 'uploads/' . $row[$c]);
            }
        }
        $db->table('media')->where('id', $mediaId)->delete();
    }
}
