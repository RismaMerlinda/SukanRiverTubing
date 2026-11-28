<?php

namespace App\Http\Controllers;

use App\Models\ChangeRequest;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ChangeRequestController extends Controller
{
    public function index(): JsonResponse
    {
        $requests = ChangeRequest::with('reservation.schedule')
            ->orderBy('created_at', 'desc')
            ->get();

        return response()->json([
            'success' => true,
            'data' => $requests,
        ]);
    }

    public function update(Request $request, string $id): JsonResponse
    {
        $validated = $request->validate([
            'status' => 'required|string|in:PENDING,APPROVED,REJECTED',
            'admin_note' => 'nullable|string',
        ]);

        $changeRequest = ChangeRequest::findOrFail($id);
        $changeRequest->update($validated);

        return response()->json([
            'success' => true,
            'message' => 'Permintaan perubahan berhasil diproses.',
            'data' => $changeRequest->load('reservation.schedule'),
        ]);
    }
}
