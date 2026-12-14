"use client";
import { createContext, useContext } from "react";
const Ctx = createContext({ readOnly: false });
export const RoleProvider = ({ role, children }: { role: string; children: React.ReactNode }) => <Ctx.Provider value={{ readOnly: role !== "admin" && role !== "editor" }}>{children}</Ctx.Provider>;
export const useReadOnly = () => useContext(Ctx).readOnly;
