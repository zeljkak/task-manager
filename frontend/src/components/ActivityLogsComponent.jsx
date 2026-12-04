import {useEffect, useState, useRef, useCallback, useLayoutEffect} from "react";
import { Link } from "react-router-dom";
import {getActivityLogs, getAllUsers} from "../services/adminService.js";
import UserAvatarComponent from "./UserAvatarComponent.jsx";
import URLComponent, { formatLinksWithNewLines } from "./URLComponent.jsx";

function ActivityLogsComponent ({ onCancel, isMobile }) {
  const [logsList, setLogsList] = useState([]);
  const [usersList, setUsersList] = useState([]);
  const [error, setError] = useState(null);

  const [taskId, setTaskId] = useState("");
  const [userId, setUserId] = useState("");

  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [hoveredTask, setHoveredTask] = useState(null);

  const [scrollWidth, setScrollWidth] = useState(0);
  const [showProxyScrollbar, setShowProxyScrollbar] = useState(false);
  const [proxyRect, setProxyRect] = useState({ left: 0, width: 0 });

  // refs to sync table head and body, and pinned horizontal scrollbar
  const headerRef = useRef(null);
  const bodyRef = useRef(null);
  const proxyScrollRef = useRef(null);
  const syncingRef = useRef(false);

  // refs to prevent stale closure in scroll listener
  const pageRef = useRef(1);
  const fetchingRef = useRef(false);
  const hasMoreRef = useRef(true);

  // task hover refs { taskId, title, status, isDeleted, loading, error, top, left }
  const hoverPreviewRef = useRef(null);

  // sync refs with state
  useEffect(() => {
    pageRef.current = page;
  }, [page]);

  useEffect(() => {
    hasMoreRef.current = hasMore;
  }, [hasMore]);

  useEffect(() => {
    if (!isMobile) return;
    setHoveredTask(null);
  }, [isMobile]);

  useEffect(() => {
    const clearHover = () => {
      setHoveredTask(null);
    };
    window.addEventListener("scroll", clearHover, true);
    return () => window.removeEventListener("scroll", clearHover, true);
  }, []);

  useLayoutEffect(() => {
    if (isMobile || !hoveredTask || !hoverPreviewRef.current) return;

    const { width: actualWidth, height: actualHeight } =
      hoverPreviewRef.current.getBoundingClientRect();
    const margin = 8;

    const clampedLeft = Math.min(
      Math.max(margin, hoveredTask.left),
      window.innerWidth - actualWidth - margin
    );

    let clampedTop = Math.min(
      hoveredTask.top,
      window.innerHeight - actualHeight - margin
    );
    clampedTop = Math.max(margin, clampedTop);

    if (
      Math.abs(clampedLeft - hoveredTask.left) > 1 ||
      Math.abs(clampedTop - hoveredTask.top) > 1
    ) {
      setHoveredTask((prev) =>
        prev
          ? { ...prev, left: clampedLeft, top: clampedTop }
          : prev
      );
    }
  }, [
    isMobile,
    hoveredTask?.taskId,
    hoveredTask?.title,
    hoveredTask?.assignedTo,
    hoveredTask?.isDeleted,
    hoveredTask?.top,
    hoveredTask?.left,
  ]);

  // for task preview
  const handleTaskMouseEnter = async (e, task) => {
    if (isMobile || !task?.id) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const previewWidth = 300;
    const left = Math.min(
      Math.max(8, rect.left),
      window.innerWidth - previewWidth - 8
    );
    const top = Math.min(rect.bottom + 6, window.innerHeight - 110);

    setHoveredTask({
      taskId: task.id,
      title: task.title || `Task #${task.id}`,
      assignedTo: task.assignedTo || null,
      isDeleted: Boolean(task.isDeleted),
      top,
      left,
    });
  };

  const handleTaskMouseLeave = () => {
    setHoveredTask(null);
  };

  const updateScrollbarMetrics = useCallback(() => {
    const bodyEl = bodyRef.current;
    if (!bodyEl) return;

    const hasOverflow = bodyEl.scrollWidth > bodyEl.clientWidth + 1;
    const bodyRect = bodyEl.getBoundingClientRect();

    setScrollWidth(bodyEl.scrollWidth);
    setProxyRect({ left: bodyRect.left, width: bodyRect.width });

    if (!hasOverflow) {
      setShowProxyScrollbar(false);
      return;
    }

    const scrollContainer = document.getElementById("content");
    const containerBottom = scrollContainer
      ? scrollContainer.getBoundingClientRect().bottom
      : window.innerHeight;

    setShowProxyScrollbar(bodyRect.bottom > containerBottom - 8);
  }, []);

  const fetchLogs = useCallback(async (pageNum, isNewFilter = false) => {
    // hard lock check
    if (fetchingRef.current && !isNewFilter) return;

    fetchingRef.current = true;
    if (!initialLoading) {
      setLoading(true);
    }
    setError(null);

    try {
      const params = {
        page: pageNum,
        perPage: 50,
      };
      if (taskId) params.taskId = taskId;
      if (userId) params.userId = userId;

      const response = await getActivityLogs({ params });
      const newLogs = response.data.activities || [];
      const more = response.data.hasMore;

      setLogsList((prev) => {
        if (isNewFilter) return newLogs;
        // deduplicate by item ID just in case
        const existingIds = new Set(prev.map((item) => item.id));
        const uniqueNewLogs = newLogs.filter((item) => !existingIds.has(item.id));
        return [...prev, ...uniqueNewLogs];
      });

      setHasMore(more);
      setPage(pageNum);
    } catch (err) {
      setError(err.response?.data?.error || "Failed to fetch logs.");
    } finally {
      setLoading(false);
      fetchingRef.current = false;
    }
  }, [taskId, userId, initialLoading]);

  const fetchLogsRef = useRef(fetchLogs);
  useEffect(() => {
    fetchLogsRef.current = fetchLogs;
  }, [fetchLogs]);

  // initial fetch for logs and users in parallel
  useEffect(() => {
    const loadInitialData = async () => {
      setInitialLoading(true);
      setError(null);
      try {
        const [logsResponse, usersResponse] = await Promise.all([
          getActivityLogs({ params: { page: 1, perPage: 50 } }),
          getAllUsers(),
        ]);

        setLogsList(logsResponse.data.activities || []);
        setHasMore(logsResponse.data.hasMore);
        setPage(1);
        setUsersList(usersResponse.data.users || []);
      } catch (err) {
        setError(err.response?.data?.error || "Failed to load activity logs.");
      } finally {
        setInitialLoading(false);
      }
    };

    loadInitialData();
  }, []);

  // #content vertical scroll listener
  useEffect(() => {
    const scrollContainer = document.getElementById("content") || window;

    const handleVerticalScroll = () => {
      const target =
        scrollContainer === window
          ? document.documentElement
          : scrollContainer;

      const { scrollTop, scrollHeight, clientHeight } = target;

      // Check vertical position relative to #content
      const isBottom = scrollHeight - scrollTop - clientHeight <= 150;

      if (isBottom && hasMoreRef.current && !fetchingRef.current) {
        const nextPage = pageRef.current + 1;
        fetchLogsRef.current(nextPage, false);
      }
    };

    scrollContainer.addEventListener("scroll", handleVerticalScroll);
    return () => scrollContainer.removeEventListener("scroll", handleVerticalScroll);
  }, []);

  // update pinned proxy scrollbar visibility and width
  useEffect(() => {
    updateScrollbarMetrics();
    window.addEventListener("resize", updateScrollbarMetrics);
    const scrollContainer = document.getElementById("content") || window;
    scrollContainer.addEventListener("scroll", updateScrollbarMetrics);

    return () => {
      window.removeEventListener("resize", updateScrollbarMetrics);
      scrollContainer.removeEventListener("scroll", updateScrollbarMetrics);
    };
  }, [updateScrollbarMetrics, logsList.length, initialLoading]);

  const handleHorizontalScroll = (e) => {
    const nextLeft = e.currentTarget.scrollLeft;

    if (headerRef.current && headerRef.current.scrollLeft !== nextLeft) {
      headerRef.current.scrollLeft = nextLeft;
    }

    if (syncingRef.current) return;
    if (proxyScrollRef.current && Math.abs(proxyScrollRef.current.scrollLeft - nextLeft) > 1) {
      syncingRef.current = true;
      proxyScrollRef.current.scrollLeft = nextLeft;
      requestAnimationFrame(() => {
        syncingRef.current = false;
      });
    }
  };

  const handleProxyScroll = (e) => {
    const nextLeft = e.currentTarget.scrollLeft;

    if (headerRef.current && headerRef.current.scrollLeft !== nextLeft) {
      headerRef.current.scrollLeft = nextLeft;
    }

    if (syncingRef.current) return;
    if (bodyRef.current && Math.abs(bodyRef.current.scrollLeft - nextLeft) > 1) {
      syncingRef.current = true;
      bodyRef.current.scrollLeft = nextLeft;
      requestAnimationFrame(() => {
        syncingRef.current = false;
      });
    }
  };

  // filter submit handler
  const handleFilter = () => {
    fetchLogs(1, true);
  };

  const assigneeLabel = hoveredTask?.assignedTo
    ? `${hoveredTask.assignedTo.firstName || ""}`.trim() : "";

  return (
    <div id="activity-logs-div">
        <div id={"activity-logs-title"}>
          <h5>Activity Logs</h5>
          <p>{logsList.length}{hasMore ? "+" : ""}</p>
        </div>
        {(initialLoading || error) &&
            <div className={"activity-logs-inline-div"}>
                {initialLoading && <p className="loading">Loading activity logs...</p>}
                {error && <p className="error-message">{error}</p>}
            </div>
        }
        {!initialLoading && (
            <>
                <div className={"activity-logs-inline-div"}>
                    <input type={"text"} name={"taskId"} value={taskId}
                       placeholder={isMobile ? "Task ID" : "Enter task ID"}
                       onChange={(e) => setTaskId(e.target.value)}
                    />
                    <select name={"userId"} value={userId}
                        onChange={(e) => setUserId(e.target.value)}
                    >
                        <option value="">{isMobile ? "User" : "Select user"}</option>
                        {usersList.map(u => (
                            <option value={u.id} key={u.id}>{u.firstName} {u.lastName}</option>
                        ))}
                    </select>
                    <button type="button" onClick={handleFilter}>Filter</button>
                    <button type="button" onClick={onCancel}>Close</button>
                </div>
                {logsList.length === 0 ? (
                    <p className={"centered-text"}>No records match the current filters</p>
                ) : (
                    <>
                        <div className="table-header-div" ref={headerRef}>
                            <table>
                                <colgroup>
                                    <col className="col-task" />
                                    <col className="col-user" />
                                    <col className="col-action" />
                                    <col className="col-field" />
                                    <col className="col-old-value" />
                                    <col className="col-new-value" />
                                    <col className="col-time" />
                                </colgroup>
                                <thead>
                                    <tr>
                                        <th>Task</th>
                                        <th>User</th>
                                        <th>Action</th>
                                        <th>Field</th>
                                        <th className={"shrink"}>Old Value</th>
                                        <th className={"shrink"}>New Value</th>
                                        <th>Time</th>
                                    </tr>
                                </thead>
                            </table>
                        </div>
                        <div className="table-body-div" ref={bodyRef} onScroll={handleHorizontalScroll}>
                            <table>
                                <colgroup>
                                    <col className="col-task" />
                                    <col className="col-user" />
                                    <col className="col-action" />
                                    <col className="col-field" />
                                    <col className="col-old-value" />
                                    <col className="col-new-value" />
                                    <col className="col-time" />
                                </colgroup>
                                <tbody>
                                    {logsList.map((a) => {
                                        const formattedOldValue = a.oldValue
                                            ? formatLinksWithNewLines(String(a.oldValue))
                                            : "";
                                        const formattedNewValue = a.newValue
                                            ? formatLinksWithNewLines(String(a.newValue))
                                            : "";

                                        return (
                                            <tr key={a.id}>
                                                <td style={{ color: a.task?.isDeleted ? "red" : "inherit" }}>
                                                    {a.task?.id ? (
                                                        <Link to={`/tasks/${a.task.id}`} target="_blank" rel="noopener noreferrer"
                                                            onMouseEnter={(e) => handleTaskMouseEnter(e, a.task)}
                                                            onMouseLeave={handleTaskMouseLeave}
                                                        >
                                                          {a.task.id}
                                                        </Link>
                                                    ) : ( "" )}
                                                </td>
                                                <td>{a.user.firstName} {a.user.lastName}</td>
                                                <td>{a.action}</td>
                                                <td>{a.field}</td>
                                                <td className={"shrink"}>
                                                  <URLComponent text={formattedOldValue} placeholder="" />
                                                </td>
                                                <td className={"shrink"}>
                                                  <URLComponent text={formattedNewValue} placeholder="" />
                                                </td>
                                                <td>
                                                    {(() => {
                                                        const d = new Date(a.createdAt);
                                                        const dateStr = d.toLocaleDateString("en-GB").replaceAll("/", ".").concat(".");
                                                        const timeStr = d.toLocaleTimeString("en-GB", {
                                                          hour: "2-digit",
                                                          minute: "2-digit",
                                                          second: "2-digit",
                                                          hour12: false,
                                                        });
                                                        return `${dateStr} ${timeStr}`;
                                                    })()}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                            {loading && <p className={"loading"}>Loading more logs...</p>}
                        </div>
                        <div ref={proxyScrollRef} onScroll={handleProxyScroll} aria-hidden="true"
                            className={`table-horizontal-proxy ${showProxyScrollbar ? "visible" : "hidden"}`}
                            style={{
                              left: `${proxyRect.left}px`,
                              width: `${proxyRect.width}px`,
                            }}
                          >
                            <div style={{ width: `${scrollWidth}px`, height: "1px" }} />
                        </div>
                    </>
                )}

                {!isMobile && hoveredTask && (
                  <div className={"link-hover-preview"}
                    style={{
                      position: "fixed",
                      top: `${hoveredTask.top}px`,
                      left: `${hoveredTask.left}px`,
                      zIndex: 1000,
                    }} ref={hoverPreviewRef}
                  >
                    <div className="link-hover-domain">
                      <strong>{hoveredTask.title}</strong>
                      {hoveredTask.isDeleted && <span> (Deleted)</span>}
                    </div>
                    <div className="link-hover-url task-hover-assignee">
                      <span>Assigned to: </span>
                      {hoveredTask.assignedTo ? (
                        <>
                          <UserAvatarComponent user={hoveredTask.assignedTo}
                                               size={20} isMobile={isMobile}
                          />
                          {assigneeLabel && <span> {assigneeLabel}</span>}
                        </>
                      ) : (
                        <span>Unassigned</span>
                      )}
                    </div>
                    <div className="link-hover-hint">Click to open in new tab</div>
                  </div>
                )}
            </>
        )}
    </div>
  );
}

export default ActivityLogsComponent;