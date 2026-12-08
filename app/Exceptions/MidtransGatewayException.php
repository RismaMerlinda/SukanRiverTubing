<?php

namespace App\Exceptions;

use Illuminate\Http\Client\ConnectionException;
use RuntimeException;

class MidtransGatewayException extends RuntimeException
{
    public function __construct(
        string $message,
        protected string $errorType = 'GATEWAY_ERROR',
        protected int $httpStatus = 502,
        ?\Throwable $previous = null
    ) {
        parent::__construct($message, $httpStatus, $previous);
    }

    public function getErrorType(): string
    {
        return $this->errorType;
    }

    public function getHttpStatus(): int
    {
        return $this->httpStatus;
    }

    public function isRetryable(): bool
    {
        return in_array($this->errorType, ['CONNECTION_TIMEOUT', 'DNS_ERROR', 'SSL_ERROR', 'GATEWAY_ERROR'], true);
    }

    public static function fromConnectionException(ConnectionException $e): self
    {
        $raw = strtolower($e->getMessage());
        $userMessage = 'Maaf, sistem pembayaran sedang mengalami gangguan koneksi. Silakan coba kembali beberapa saat lagi. Reservasi Anda belum dinyatakan lunas.';

        if (str_contains($raw, 'curl error 6') || str_contains($raw, 'could not resolve host')) {
            return new self($userMessage, 'DNS_ERROR', 503, $e);
        }

        if (
            str_contains($raw, 'curl error 35')
            || str_contains($raw, 'curl error 51')
            || str_contains($raw, 'curl error 60')
            || str_contains($raw, 'ssl')
            || str_contains($raw, 'certificate')
        ) {
            return new self($userMessage, 'SSL_ERROR', 503, $e);
        }

        if (
            str_contains($raw, 'curl error 28')
            || str_contains($raw, 'curl error 7')
            || str_contains($raw, 'timed out')
            || str_contains($raw, 'timeout')
            || str_contains($raw, 'failed to connect')
        ) {
            return new self($userMessage, 'CONNECTION_TIMEOUT', 503, $e);
        }

        return new self($userMessage, 'GATEWAY_ERROR', 503, $e);
    }

    public static function fromHttpStatus(int $status, string $gatewayMessage = ''): self
    {
        if ($status === 401) {
            return new self(
                'Autentikasi ke sistem pembayaran gagal (HTTP 401). Silakan hubungi admin untuk memeriksa kredensial gateway.',
                'AUTH_ERROR',
                502
            );
        }

        if ($status === 403) {
            return new self(
                'Akses ke layanan pembayaran ditolak sementara (HTTP 403). Silakan coba lagi atau hubungi admin.',
                'FORBIDDEN',
                502
            );
        }

        if ($status === 400 || $status === 422) {
            $detail = $gatewayMessage !== '' ? "Permintaan transaksi ditolak: {$gatewayMessage}" : 'Data transaksi pembayaran digital tidak valid.';
            return new self($detail, 'VALIDATION_ERROR', 422);
        }

        return new self(
            'Maaf, sistem pembayaran sedang mengalami gangguan koneksi. Silakan coba kembali beberapa saat lagi. Reservasi Anda belum dinyatakan lunas.',
            'GATEWAY_ERROR',
            502
        );
    }
}
