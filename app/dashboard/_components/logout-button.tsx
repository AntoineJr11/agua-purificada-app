"use client";

import { supabaseBrowser } from "@/lib/supabase-browser";


export default function LogoutButton() {
  async function handleLogout() {
    await supabaseBrowser.auth.signOut();
    window.location.replace("/login");
  }

  return (
    <button
      onClick={handleLogout}
      className="bg-red-600 text-white px-3 py-2 rounded-lg text-sm font-medium hover:bg-red-700"
    >
      Cerrar sesión
    </button>
  );
}