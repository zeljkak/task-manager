import { useEffect, useState, useRef, useMemo, useCallback } from "react";
import { useOutletContext, useSearchParams } from "react-router-dom";
import { DragDropContext } from "@hello-pangea/dnd";
import ProjectCardComponent from "../components/ProjectCardComponent.jsx";
import ProjectStatusComponent from "../components/ProjectStatusComponent.jsx";
import ProjectFilterComponent from "../components/ProjectFilterComponent.jsx";
import { getProjects, archiveProject, unarchiveProject } from "../services/projectService.js";
import { useAuth } from "../context/useAuth.js";

const DEFAULT_FILTERS = {
  projectText: "",
  createdById: "",
  createdBefore: "",
  createdAfter: ""
};

const INT_KEYS = ["createdById"];
const PER_PAGE = 5;
const PROJECTS_MAX_PAGE_KEY = "projects_fetched_max_page";

const parseFiltersFromSearchParams = (searchParams) => {
  const current = { ...DEFAULT_FILTERS };

  for (const key of Object.keys(DEFAULT_FILTERS)) {
    if (!searchParams.has(key)) continue;

    const rawVal = searchParams.get(key);

    if (INT_KEYS.includes(key) && rawVal !== "" && !isNaN(rawVal)) {
      current[key] = parseInt(rawVal, 10);
    } else {
      current[key] = rawVal;
    }
  }
  return current;
};

const readSavedMaxPage = (filterKey) => {
  try {
    const raw = sessionStorage.getItem(PROJECTS_MAX_PAGE_KEY);
    if (!raw) return 1;

    const parsed = JSON.parse(raw);
    if (!parsed || parsed.filterKey !== filterKey) return 1;

    const maxPage = parseInt(parsed.maxPage, 10);
    return Number.isFinite(maxPage) && maxPage > 1 ? maxPage : 1;
  } catch (err) {
    console.warn("Failed to read saved project page count:", err);
    return 1;
  }
};

const clearSavedMaxPage = () => {
  try {
    sessionStorage.removeItem(PROJECTS_MAX_PAGE_KEY);
  } catch (err) {
    console.warn("Failed to clear saved project page count:", err);
  }
};

const writeSavedMaxPage = (filterKey, maxPage) => {
  try {
    const existing = readSavedMaxPage(filterKey);
    const nextMaxPage = Math.max(existing, maxPage);
    sessionStorage.setItem(
      PROJECTS_MAX_PAGE_KEY,
      JSON.stringify({ filterKey, maxPage: nextMaxPage })
    );
  } catch (err) {
    console.warn("Failed to save project page count:", err);
  }
};

export default function Projects() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const [projectItems, setProjectItems] = useState([]);
  const [hasMoreByStatus, setHasMoreByStatus] = useState({});
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const pageRef = useRef(1);
  const hasMoreRef = useRef(false);
  const fetchingRef = useRef(false);

  const [highlightedProjectId, setHighlightedProjectId] = useState(null);
  const highlightTimeoutRef = useRef(null);
  const scrollTargetProjectIdRef = useRef(null);

  const canEdit = Boolean(user && user.roleId === 1);

  const { isMobile, isDraggable, users = [], refreshDropdowns } = useOutletContext();
  const iconSize = isMobile ? 34 : 24;

  useEffect(() => {
    pageRef.current = page;
  }, [page]);

  useEffect(() => {
    hasMoreRef.current = hasMore;
  }, [hasMore]);

  useEffect(() => {
    return () => {
      if (highlightTimeoutRef.current) {
        clearTimeout(highlightTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const targetId = scrollTargetProjectIdRef.current;
    if (!targetId || initialLoading) return;

    const element =
      document.getElementById(`project-${targetId}`) ||
      document.getElementById(String(targetId)) ||
      document.querySelector(`[data-scroll-target="${targetId}"]`);

    if (element) {
      scrollTargetProjectIdRef.current = null;
      requestAnimationFrame(() => {
        element.scrollIntoView({
          behavior: "smooth",
          block: "center",
          inline: "center"
        });
      });
    }
  }, [highlightedProjectId, projectItems, initialLoading]);

  const filters = useMemo(
    () => parseFiltersFromSearchParams(searchParams),
    [searchParams]
  );

  const filterKey = useMemo(() => JSON.stringify(filters), [filters]);

  const updateFilters = useCallback((updates) => {
    setSearchParams((prev) => {
      const newParams = new URLSearchParams(prev);

      Object.entries(updates).forEach(([key, val]) => {
        if (val !== undefined && val !== null && val !== "") {
          newParams.set(key, String(val));
        } else {
          newParams.delete(key);
        }
      });

      return newParams;
    }, { replace: true });
  }, [setSearchParams]);

  const clearAllFilters = useCallback(() => {
    setSearchParams({}, { replace: true });
  }, [setSearchParams]);

  const fetchSinglePage = useCallback(async (pageNum, { isNewFilter = false, recordMaxPage = true } = {}) => {
    setError("");

    if (isNewFilter) {
      setInitialLoading(true);
    } else {
      setLoadingMore(true);
    }

    try {
      const apiFilters = {
        ...filters,
        page: pageNum,
        perPage: PER_PAGE,
      };

      if (apiFilters.createdBefore && !isNaN(new Date(apiFilters.createdBefore))) {
        apiFilters.createdBefore = new Date(apiFilters.createdBefore).toISOString();
      }
      if (apiFilters.createdAfter && !isNaN(new Date(apiFilters.createdAfter))) {
        apiFilters.createdAfter = new Date(apiFilters.createdAfter).toISOString();
      }

      const response = await getProjects(apiFilters);
      const data = response?.data ?? response ?? {};
      const newProjects = data.projects || [];
      const more = Boolean(data.hasMore ?? data.has_more);
      const moreByStatus = data.hasMoreByStatus ?? data.has_more_by_status ?? {};

      setProjectItems((prev) => {
        if (isNewFilter || pageNum === 1) return newProjects;
        const existingIds = new Set(prev.map((item) => item.id));
        const uniqueNewProjects = newProjects.filter((item) => !existingIds.has(item.id));
        return [...prev, ...uniqueNewProjects];
      });

      setHasMoreByStatus(moreByStatus);
      setHasMore(more);
      setPage(pageNum);
      pageRef.current = pageNum;
      hasMoreRef.current = more;

      if (recordMaxPage) {
        writeSavedMaxPage(filterKey, pageNum);
      }

      return { newProjects, more };
    } catch (err) {
      console.error("Failed to fetch projects:", err);
      setError(err.response?.data?.error || "Failed to load projects");
      return { newProjects: [], more: false };
    } finally {
      setInitialLoading(false);
      setLoadingMore(false);
    }
  }, [filters, filterKey]);

  const loadPagesUpTo = useCallback(async (targetMaxPage) => {
    if (fetchingRef.current) return;
    fetchingRef.current = true;

    try {
      const firstResult = await fetchSinglePage(1, { isNewFilter: true, recordMaxPage: true });
      let canContinue = firstResult.more;

      for (let p = 2; p <= targetMaxPage && canContinue; p++) {
        const nextResult = await fetchSinglePage(p, { isNewFilter: false, recordMaxPage: true });
        canContinue = nextResult.more;
      }
    } finally {
      fetchingRef.current = false;
    }
  }, [fetchSinglePage]);

  const fetchNextPage = useCallback(async () => {
    if (fetchingRef.current || !hasMoreRef.current) return;
    fetchingRef.current = true;
    try {
      const nextPage = pageRef.current + 1;
      await fetchSinglePage(nextPage, { isNewFilter: false, recordMaxPage: true });
    } finally {
      fetchingRef.current = false;
    }
  }, [fetchSinglePage]);

  const fetchNextPageRef = useRef(fetchNextPage);
  useEffect(() => {
    fetchNextPageRef.current = fetchNextPage;
  }, [fetchNextPage]);

  const handleProjectCreated = useCallback(async (createdProject) => {
    if (createdProject?.id) {
      scrollTargetProjectIdRef.current = createdProject.id;
      setHighlightedProjectId(createdProject.id);
      if (highlightTimeoutRef.current) {
        clearTimeout(highlightTimeoutRef.current);
      }
      highlightTimeoutRef.current = setTimeout(() => {
        setHighlightedProjectId(null);
      }, 3000);
    }

    const targetPages = Math.max(pageRef.current, readSavedMaxPage(filterKey));
    clearSavedMaxPage();
    await loadPagesUpTo(targetPages);
    if (refreshDropdowns) {
      await refreshDropdowns();
    }
  }, [filterKey, loadPagesUpTo, refreshDropdowns]);

  useEffect(() => {
    const savedMaxPage = readSavedMaxPage(filterKey);
    loadPagesUpTo(savedMaxPage);
  }, [filterKey, loadPagesUpTo]);

  useEffect(() => {
    const scrollContainer = document.getElementById("content") || window;

    const handleVerticalScroll = () => {
      const target =
        scrollContainer === window
          ? document.documentElement
          : scrollContainer;

      const { scrollTop, scrollHeight, clientHeight } = target;
      const isBottom = scrollHeight - scrollTop - clientHeight <= 150;

      if (isBottom && hasMoreRef.current && !fetchingRef.current) {
        fetchNextPageRef.current();
      }
    };

    scrollContainer.addEventListener("scroll", handleVerticalScroll);
    return () => scrollContainer.removeEventListener("scroll", handleVerticalScroll);
  }, []);

  const syncUpdates = async () => {
    clearSavedMaxPage();
    await loadPagesUpTo(1);
    if (refreshDropdowns) {
      await refreshDropdowns();
    }
  };

  const handleDragEnd = async (result) => {
    if (isDraggable) return;

    const { destination, source, draggableId } = result;

    if (!destination) return;
    if (destination.droppableId === source.droppableId) return;
    if (!canEdit) return;

    const projectId = parseInt(draggableId, 10);
    const targetProject = projectItems.find((p) => p.id === projectId);
    if (!targetProject) return;

    const isArchiving = destination.droppableId === "archived";

    setProjectItems((prev) => {
      const remaining = prev.filter((p) => p.id !== projectId);
      const updated = {
        ...targetProject,
        archived: isArchiving,
      };
      return [updated, ...remaining];
    });

    try {
      if (isArchiving) {
        await archiveProject(projectId);
      } else {
        await unarchiveProject(projectId);
      }

      clearSavedMaxPage();
      await loadPagesUpTo(1);
      if (refreshDropdowns) {
        await refreshDropdowns();
      }
    } catch (err) {
      console.error("Failed to update project archive state on drag drop:", err);
      clearSavedMaxPage();
      loadPagesUpTo(1);
    }
  };

  const grouped = useMemo(() => {
    return (projectItems || []).reduce(
      (acc, project) => {
        const key = project.archived ? "archived" : "active";
        acc[key].push(project);
        return acc;
      },
      { active: [], archived: [] }
    );
  }, [projectItems]);

  const sections = [
    { key: "active", status: "active" },
    { key: "archived", status: "archived" }
  ];

  return (
    <>
      <ProjectFilterComponent filters={filters}
        onFilterChange={updateFilters} onClearAll={clearAllFilters}
        isMobile={isMobile} options={{ users }}
        buttonOnCreated={handleProjectCreated} canEdit={canEdit}
      />

      {initialLoading ? (
        <div className="spinner">
          <p className="loading">Loading projects...</p>
        </div>
      ) : error ? (
        <div className="error-message">
          <p className="error">{error}</p>
        </div>
      ) : (
        <>
          <DragDropContext onDragEnd={handleDragEnd}>
            <div id={"all-projects"}>
              {sections.map((section) => (
                <ProjectStatusComponent key={section.key} status={section.status}
                  size={iconSize} length={grouped[section.key].length}
                  hasMore={Boolean(hasMoreByStatus[section.key])}
                >
                  {grouped[section.key].map((project, index) => (
                    <ProjectCardComponent key={project.id} project={project} size={iconSize}
                      index={index} canEdit={canEdit} isMobile={isDraggable}
                      isHighlighted={project.id === highlightedProjectId}
                    />
                  ))}
                </ProjectStatusComponent>
              ))}
            </div>
          </DragDropContext>
          {loadingMore && <p className="loading">Loading more projects...</p>}
        </>
      )}

      {message && (<p className={"message"}>{message}</p>)}
    </>
  );
}