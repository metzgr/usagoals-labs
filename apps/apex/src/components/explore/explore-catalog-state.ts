import type { SearchCatalogGroup } from "@/api/client";
import type { A11Part6Term } from "@/lib/a11-goal-terms";

export interface ExploreCatalogState {
  a11Term?: A11Part6Term;
  detailGroup: SearchCatalogGroup | null;
  page: number;
}

export type ExploreCatalogAction =
  | { type: "reset_page" }
  | { type: "set_page"; page: number }
  | { type: "set_detail"; group: SearchCatalogGroup | null }
  | { type: "select_a11_term"; term?: A11Part6Term };

export const INITIAL_EXPLORE_CATALOG_STATE: ExploreCatalogState = {
  detailGroup: null,
  page: 0,
};

export function exploreCatalogReducer(
  state: ExploreCatalogState,
  action: ExploreCatalogAction
): ExploreCatalogState {
  switch (action.type) {
    case "reset_page":
      return state.page === 0 ? state : { ...state, page: 0 };
    case "set_page":
      return { ...state, page: action.page };
    case "set_detail":
      return { ...state, detailGroup: action.group };
    case "select_a11_term":
      return {
        ...state,
        a11Term: action.term,
        detailGroup: null,
        page: 0,
      };
  }
}
