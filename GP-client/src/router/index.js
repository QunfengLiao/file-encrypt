import {
    createRouter,
    createWebHistory
} from 'vue-router'
import 'nprogress/nprogress.css'
import NProgress from 'nprogress'
import {
    getToken, clearToken
} from '@/utils/cookie'
import userService from '@/api/user'
import {
    useUserStore
} from '@/stores/user'
import {
    useFileStore
} from '@/stores/file'
import {
    ElMessage
} from 'element-plus'
NProgress.configure({ showSpinner: false })

const router = createRouter({
    history: createWebHistory(
        import.meta.env.BASE_URL),
    routes: [{
        path: '/',
        name: 'Index',
        redirect: '/dashboard',
        component: () => import('@/layout/index.vue'),
        // component: () => import('@/views/test/index.vue'),
        children: [{
            path: '/dashboard',
            name: 'Dashboard',
            component: () => import('@/views/dashboard/index.vue')
        }, {
            path: '/security',
            name: 'Security',
            component: () => import('@/views/security/index.vue')
        }, {
            path: '/docs',
            name: 'Docs',
            component: () => import('@/views/list-page/doc/index.vue')
        },
        {
            path: '/files',
            name: 'Files',
            component: () => import('@/views/list-page/file/index.vue')
        },
        {
            path: '/imgs',
            name: 'Imgs',
            component: () => import('@/views/list-page/img/index.vue')
        },
        {
            path: '/musics',
            name: 'Musics',
            component: () => import('@/views/list-page/music/index.vue')
        },
        {
            path: '/recycles',
            name: 'Recycles',
            component: () => import('@/views/list-page/recycle/index.vue')
        },
        {
            path: '/shares',
            name: 'Shares',
            component: () => import('@/views/list-page/share/index.vue')
        },
        {
            path: '/sharesToMe',
            name: 'SharesToMe',
            component: () => import('@/views/list-page/shareToMe/index.vue')
        },
        {
            path: '/videos',
            name: 'Videos',
            component: () => import('@/views/list-page/video/index.vue')
        }
        ]
    },
    {
        path: '/admin',
        name: 'Admin',
        redirect: '/admin/home',
        component: () => import('@/layout/index.vue'),
        children: [{
            path: '/admin/home',
            name: 'AdminHome',
            component: () => import('@/views/admin/home-page/index.vue')
        },
        {
            path: '/admin/user',
            name: 'AdminUser',
            component: () => import('@/views/admin/users/index.vue')
        },
        {
            path: '/admin/attribute',
            name: 'AdminAttribute',
            component: () => import('@/views/admin/attribute/index.vue')
        }
        ]
    },
    {
        path: '/login',
        name: 'Login',
        component: () => import('@/views/login/index.vue')
        // component: () => import('@/views/test.vue')
    },
    // {
    //     path: '/share/:shareId',
    //     name: 'Share',
    //     component: () => import('@/views/share/index.vue')
    // },
    {
        path: '/preview/code/:fileId',
        name: 'PreviewCode',
        component: () => import('@/views/preview/code/index.vue')
    },
    {
        path: '/preview/office/:fileId',
        name: 'PreviewOffice',
        component: () => import('@/views/preview/office/index.vue')
    },
    {
        path: '/preview/iframe/:fileId',
        name: 'PreviewIframe',
        component: () => import('@/views/preview/iframe/index.vue')
    },
    {
        path: '/preview/music/:parentId/:fileId',
        name: 'PreviewMusic',
        component: () => import('@/views/preview/music/index.vue')
    },
    {
        path: '/preview/video/:parentId/:fileId',
        name: 'PreviewVideo',
        component: () => import('@/views/preview/video/index.vue')
    },
    {
        path: '/500',
        name: 'Error500',
        component: () => import('@/views/error/500/index.vue')
    },
    {
        path: '/404',
        name: 'Error404',
        component: () => import('@/views/error/404/index.vue')
    },
    {
        path: '/:pathMatch(.*)*',
        redirect: '/404',
        hidden: true
    }
    ]
})

const toIndexPageList = ['Login'],
    whiteList = ['Login', 'Share', 'Error404', 'Error500']

router.beforeEach(async (to, from, next) => {
    NProgress.start();
    const hasToken = getToken();
    const userStore = useUserStore();
    const fileStore = useFileStore();

    // 添加一个处理中的错误代码10的标志，防止无限循环
    const isRedirectingForAuth = to.query.authRedirect === 'true';

    if (hasToken) {
        if (toIndexPageList.includes(to.name)) {
            next({ name: 'Index' });
            return;
        }

        let redirect = to.query.redirect;
        if (!redirect || to.path === redirect) {
            if (!userStore.username) {
                // 如果已经因为身份验证问题重定向了，直接进入登录页面并清理状态
                if (isRedirectingForAuth) {
                    clearToken();
                    userStore.clear();
                    next({ name: 'Login' });
                    return;
                }

                try {
                    const res = await userService.promiseInfo();
                    console.log(res);
                    fileStore.setParentId(res.data.rootFileId);
                    fileStore.setDefaultParentId(res.data.rootFileId);
                    fileStore.setDefaultParentFilename(res.data.rootFilename);
                    userStore.setUsername(res.data.username);
                    userStore.setUserRole(res.data.role);
                    userStore.setAttributes(res.data.attributes);

                    if (to.path.startsWith('/admin') && res.data.role !== 'admin') {
                        ElMessage.error('无访问权限');
                        next({ name: 'Index' });
                    } else if (!to.path.startsWith('/admin') && res.data.role === 'admin') {
                        next({ name: 'Admin' });
                    } else {
                        next();
                    }
                } catch (err) {
                    ElMessage.error(err.message);
                    if (err.code === 4) {
                        userStore.logout();
                        next({ name: 'Index' });
                    } else if (err.code === 10) {
                        // 清除token并标记为身份验证问题
                        clearToken();
                        userStore.clear();
                        fileStore.clear();
                        // 添加标记，表明这是一个由于身份验证导致的重定向
                        next({
                            name: 'Login',
                            query: { authRedirect: 'true' }
                        });
                    } else {
                        next();
                    }
                }
            } else {
                if (to.path.startsWith('/admin') && userStore.userRole !== 'admin') {
                    ElMessage.error('无访问权限');
                    next({ name: 'Index' });
                } else if (!to.path.startsWith('/admin') && userStore.userRole === 'admin') {
                    next({ name: 'Admin' });
                } else {
                    next();
                }
            }
        } else {
            next({ path: redirect });
        }
    } else {
        if (whiteList.includes(to.name)) {
            next();
        } else {
            next({
                name: 'Login',
                query: { redirect: to.fullPath }
            });
        }
    }
});


router.afterEach(() => {
    document.title = '医联 MediLink · 跨机构远程会诊文件共享'
    NProgress.done();
});

export default router
