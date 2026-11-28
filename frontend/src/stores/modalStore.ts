import { create } from "zustand";

export type ModalId = "config" | "visualizer";

interface ModalStoreState {
  activeModal: ModalId | null;
  setActiveModal: (id: ModalId) => void;
  getZIndex: (id: ModalId) => number;
}

export const useModalStore = create<ModalStoreState>((set, get) => ({
  activeModal: null,
  setActiveModal: (id) => set({ activeModal: id }),
  getZIndex: (id) => (get().activeModal === id ? 42 : 40),
}));

export default useModalStore;
