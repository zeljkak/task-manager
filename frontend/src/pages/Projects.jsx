import { useEffect, useState, useRef, useMemo, useCallback } from "react";
import { useOutletContext, useSearchParams } from "react-router-dom";
import { DragDropContext } from "@hello-pangea/dnd";
import ProjectCardComponent from "../components/ProjectCardComponent.jsx";
import ProjectStatusComponent from "../components/ProjectStatusComponent.jsx";
import ProjectFilterComponent from "../components/ProjectFilterComponent.jsx";
import { getProjects, archiveProject, unarchiveProject } from "../services/projectService.js";
import { useAuth } from "../context/useAuth.js";
import { createMaxPageStorage } from "../utils/paginationStorage.js";
import { parseSearchParamsToFilters } from "../utils/filterParams.js";
import { usePaginatedScroll } from "../utils/usePaginatedScroll.js";
import { scrollElementIntoViewCentered } from "../utils/scrollHelpers.js";
import { isAdmin } from "../utils/permissions.js";
import { buildUpdatedSearchParams } from "../utils/searchParamsHelpers.js";


const DEFAULT_FILTERS = {
  projectText: "",
  createdById: "",
  createdBefore: "",
  createdAfter: ""
};

const INT_KEYS = ["createdById"];
const PER_PAGE = 5;

const { readSavedMaxPage, writeSavedMaxPage, clearSavedMaxPage } = createMaxPageStorage(
  "projects_fetched_max_page",
  "project page count"
);

const parseFiltersFromSearchParams = (searchParams) =>
  parseSearchParamsToFilters(searchParams, DEFAULT_FILTERS, {
    intKeys: INT_KEYS,
  });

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

  const [highlightedProjectId, setHighlightedProjectId] = useState(null);
  const highlightTimeoutRef = useRef(null);
  const scrollTargetProjectIdRef = useRef(null);

  const { isMobile, isDraggable, users = [], refreshDropdowns } = useOutletContext();
  const iconSize = isMobile ? 34 : 24;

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
      scrollElementIntoViewCentered(element);
    }
  }, [highlightedProjectId, projectItems, initialLoading]);

  const filters = useMemo(
    () => parseFiltersFromSearchParams(searchParams),
    [searchParams]
  );

  const filterKey = useMemo(() => JSON.stringify(filters), [filters]);

  const updateFilters = useCallback((updates) => {
    setSearchParams((prev) => buildUpdatedSearchParams(prev, updates), { replace: true });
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

  const { pageRef, loadPagesUpTo } = usePaginatedScroll({
    fetchSinglePage,
    page,
    hasMore,
  });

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
  }, [filterKey, loadPagesUpTo, pageRef, refreshDropdowns]);

  useEffect(() => {
    const savedMaxPage = readSavedMaxPage(filterKey);
    loadPagesUpTo(savedMaxPage);
  }, [filterKey, loadPagesUpTo]);

  const handleDragEnd = async (result) => {
    if (isDraggable) return;

    const { destination, source, draggableId } = result;

    if (!destination) return;
    if (destination.droppableId === source.droppableId) return;

    const projectId = parseInt(draggableId, 10);
    const targetProject = projectItems.find((p) => p.id === projectId);
    if (!targetProject) return;

    if (!isAdmin(user)) return;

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
        buttonOnCreated={handleProjectCreated} canEdit={isAdmin(user)}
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
                      index={index} canEdit={isAdmin(user)} isMobile={isDraggable}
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