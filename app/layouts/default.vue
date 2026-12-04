<template>
  <div>
    <UHeader
      title="StackBridge"
      to="/"
    >
      <template #right>
        <AiModeSelect />
        <UColorModeButton />
      </template>
    </UHeader>
    <UMain>
      <slot />
    </UMain>
  </div>
</template>
