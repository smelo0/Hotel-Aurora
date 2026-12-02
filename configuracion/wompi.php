<?php
declare(strict_types=1);

function wompiPublicKey(): string
{
    return trim((string) (
        getenv('WOMPI_PUBLIC_KEY')
        ?: ($_ENV['WOMPI_PUBLIC_KEY'] ?? $_SERVER['WOMPI_PUBLIC_KEY'] ?? 'pub_prod_oIXAfuJfGglWlmd5PAqrhWirh3VU66RQ')
    ));
}

if (!defined('WOMPI_PUBLIC_KEY')) {
    define('WOMPI_PUBLIC_KEY', wompiPublicKey());
}

function wompiPrivateKey(): string
{
    return trim((string) (
        getenv('WOMPI_PRIVATE_KEY')
        ?: ($_ENV['WOMPI_PRIVATE_KEY'] ?? $_SERVER['WOMPI_PRIVATE_KEY'] ?? '')
    ));
}

function wompiEventsSecret(): string
{
    return trim((string) (
        getenv('WOMPI_EVENTS_SECRET')
        ?: ($_ENV['WOMPI_EVENTS_SECRET'] ?? $_SERVER['WOMPI_EVENTS_SECRET'] ?? '')
    ));
}

function wompiIntegritySecret(): string
{
    return trim((string) (
        getenv('WOMPI_INTEGRITY_SECRET')
        ?: ($_ENV['WOMPI_INTEGRITY_SECRET'] ?? $_SERVER['WOMPI_INTEGRITY_SECRET'] ?? '')
    ));
}

function wompiApiUrl(string $transactionId): string
{
    return 'https://production.wompi.co/v1/transactions/' . rawurlencode($transactionId);
}

function verificarTransaccionWompi(string $transactionId, int $amountInCents): array
{
    $privateKey = wompiPrivateKey();
    if ($privateKey === '') {
        throw new RuntimeException('wompi_private_key_missing');
    }

    $curl = curl_init(wompiApiUrl($transactionId));
    curl_setopt_array($curl, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 15,
        CURLOPT_HTTPHEADER => [
            'Authorization: Bearer ' . $privateKey,
            'Accept: application/json',
        ],
    ]);

    $response = curl_exec($curl);
    $httpCode = (int) curl_getinfo($curl, CURLINFO_HTTP_CODE);
    $curlError = curl_error($curl);
    curl_close($curl);

    if ($response === false || $curlError !== '' || $httpCode < 200 || $httpCode >= 300) {
        throw new RuntimeException('wompi_transaction_unavailable');
    }

    $payload = json_decode($response, true);
    $transaction = $payload['data'] ?? null;
    if (!is_array($transaction) || (string) ($transaction['id'] ?? '') !== $transactionId) {
        throw new RuntimeException('wompi_transaction_invalid');
    }

    if (($transaction['status'] ?? '') !== 'APPROVED') {
        throw new RuntimeException('wompi_transaction_not_approved');
    }

    if (($transaction['currency'] ?? '') !== 'COP'
        || (int) ($transaction['amount_in_cents'] ?? 0) !== $amountInCents) {
        throw new RuntimeException('wompi_transaction_amount_mismatch');
    }

    return $transaction;
}
