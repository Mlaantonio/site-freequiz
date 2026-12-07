import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { pusherServer } from "@/lib/pusher";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ pin: string }> }
) {
  try {
    const { pin } = await params;
    const { nickname } = await request.json();

    if (!nickname || nickname.trim().length < 2) {
      return NextResponse.json(
        { error: "Informe um apelido com pelo menos 2 caracteres." },
        { status: 400 }
      );
    }

    const room = await prisma.gameRoom.findUnique({
      where: { pin },
    });

    if (!room || room.status === "FINISHED") {
      return NextResponse.json(
        { error: "Sala não encontrada ou já encerrada." },
        { status: 404 }
      );
    }

    const auth = await getCurrentUser();
    const cleanNickname = nickname.trim();

    const existing = await prisma.roomPlayer.findUnique({
      where: {
        roomId_nickname: { roomId: room.id, nickname: cleanNickname },
      },
    });

    if (existing) {
      return NextResponse.json(
        { error: "Este apelido já está em uso nesta sala." },
        { status: 409 }
      );
    }

    const player = await prisma.roomPlayer.create({
      data: {
        roomId: room.id,
        nickname: cleanNickname,
        userId: auth?.user.id ?? null,
      },
    });

    // Notifica a tela do apresentador e demais jogadores em tempo real
    await pusherServer.trigger(`room-${pin}`, "player-joined", {
      player: {
        id: player.id,
        nickname: player.nickname,
        score: player.score,
      },
    });

    return NextResponse.json({ player, roomId: room.id }, { status: 201 });
  } catch (error) {
    console.error("Erro ao entrar na sala:", error);
    return NextResponse.json({ error: "Erro ao entrar na sala." }, { status: 500 });
  }
}