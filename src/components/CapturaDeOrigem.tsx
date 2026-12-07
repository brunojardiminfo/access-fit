"use client";

import { useEffect } from "react";
import { capturarOrigem } from "@/lib/origem";

/**
 * Guarda a marcação do link assim que a página abre.
 *
 * Componente vazio de propósito: não desenha nada, só não deixa a origem se
 * perder na primeira navegação.
 */
export default function CapturaDeOrigem() {
  useEffect(() => { capturarOrigem(window.location.search); }, []);
  return null;
}
