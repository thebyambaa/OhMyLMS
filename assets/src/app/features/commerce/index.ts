import { lazy } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import type { FeatureDefinition } from '../types';

/** Order list at `#/orders`. */
export const orders: FeatureDefinition = {
	id: 'orders',
	title: __( 'Orders', 'ohmylms' ),
	path: '/orders',
	group: 'commerce',
	tab: 'orders',
	capability: 'manage_options',
	component: lazy(
		() =>
			import(
				/* webpackChunkName: "admin-app-commerce" */ './OrdersPage'
			)
	),
};

/** Order details at `#/orders/<id>`; a separate route entry that shares the chunk with the list. */
export const orderDetail: FeatureDefinition = {
	id: 'order-detail',
	title: __( 'Order', 'ohmylms' ),
	path: '/orders/:id',
	group: 'commerce',
	tab: 'orders',
	extensionRoute: '/order-edit/:id',
	hidden: true,
	capability: 'manage_options',
	component: lazy(
		() =>
			import(
				/* webpackChunkName: "admin-app-commerce" */ './OrderDetailPage'
			)
	),
};

/** Account Hub › Cohorts at `#/cohorts` (`cohort=<id>` opens one); formerly Commerce › Cohorts and `/memberships?panel=cohorts`. */
export const cohorts: FeatureDefinition = {
	id: 'cohorts',
	title: __( 'Groups', 'ohmylms' ),
	path: '/cohorts',
	group: 'accounts',
	tab: 'cohorts',
	capability: 'manage_options',
	component: lazy(
		() =>
			import(
				/* webpackChunkName: "admin-app-cohorts" */ './cohorts/CohortsPanel'
			)
	),
};

/** Engagement › Automations at `#/automations` (`rule=`, `show=log`); formerly Commerce › Automations and `/memberships?panel=automations`. */
export const automations: FeatureDefinition = {
	id: 'automations',
	title: __( 'Automatic actions', 'ohmylms' ),
	path: '/automations',
	group: 'engagement',
	tab: 'automations',
	capability: 'manage_options',
	component: lazy(
		() =>
			import(
				/* webpackChunkName: "admin-app-automations" */ './automations/AutomationsPanel'
			)
	),
};

/** Coupon list and editor at `#/coupons`. */
export const coupons: FeatureDefinition = {
	id: 'coupons',
	title: __( 'Coupons', 'ohmylms' ),
	path: '/coupons',
	group: 'commerce',
	tab: 'coupons',
	capability: 'manage_options',
	component: lazy(
		() =>
			import(
				/* webpackChunkName: "admin-app-commerce" */ './CouponsPage'
			)
	),
};
